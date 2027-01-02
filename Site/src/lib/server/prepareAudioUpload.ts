import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type } from "arktype"
import { audioUploadMaxBytes, audioUploadMaxSeconds } from "#lib/audioUpload.ts"
import { audioTool } from "#lib/server/audioTool.ts"
import {
	inspectOpusUpload,
	matchesAscii,
	validateAudioUpload,
} from "#lib/server/audioUpload.ts"
import { readLimited, TooLargeError } from "#lib/server/readLimited.ts"
import { inspectMidiUpload } from "./midiUpload.ts"

export type AudioUploadPreparation =
	| { ok: true; bytes: ArrayBuffer }
	| {
			ok: false
			reason:
				| "invalid"
				| "tooLarge"
				| "tooLong"
				| "unavailable"
				| "conversionFailed"
	  }

type InputFormat = "vorbis" | "opus" | "mp3" | "wav" | "flac"
type ToolFailure = "invalid" | "tooLarge" | "conversionFailed"

const maxConversions = 2
const outputSampleRate = 48_000
const probeOutputLimit = 64 * 1024
const probeTimeout = 10_000
const conversionTimeout = 60_000
const invalid = { ok: false, reason: "invalid" } as const
let conversions = 0

/** Check the WAV chunk boundaries so a decoder cannot silently accept a truncated data chunk. */
function validWave(bytes: Uint8Array): boolean {
	if (bytes.length < 12 || !matchesAscii(bytes, 8, "WAVE")) return false
	const littleEndian = matchesAscii(bytes, 0, "RIFF")
	if (!littleEndian && !matchesAscii(bytes, 0, "RIFX")) return false
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	if (view.getUint32(4, littleEndian) + 8 !== bytes.length) return false
	let offset = 12
	let hasFormat = false
	let hasData = false
	while (offset < bytes.length) {
		if (offset + 8 > bytes.length) return false
		const size = view.getUint32(offset + 4, littleEndian)
		if (offset + 8 + size + (size % 2) > bytes.length) return false
		if (matchesAscii(bytes, offset, "fmt ")) {
			if (hasFormat || size < 16) return false
			hasFormat = true
		} else if (matchesAscii(bytes, offset, "data")) {
			if (!hasFormat || hasData || !size) return false
			hasData = true
		}
		offset += 8 + size + (size % 2)
	}
	return hasFormat && hasData
}

/** Checks native FLAC metadata and reads the declared duration, if the encoder supplied a sample count. */
function inspectFlac(
	buffer: ArrayBuffer
): number | "invalid" | "tooLong" | undefined {
	const bytes = new Uint8Array(buffer)
	const view = new DataView(buffer)
	// STREAMINFO must be the first metadata block and its contents occupy exactly 34 bytes.
	if (
		bytes.length < 42 ||
		(bytes[4] & 0x7f) !== 0 ||
		(view.getUint32(4) & 0xffffff) !== 34
	)
		return "invalid"
	const info = view.getBigUint64(18)
	const sampleRate = Number(info >> 44n)
	const channels = Number((info >> 41n) & 7n) + 1
	const bits = Number((info >> 36n) & 31n) + 1
	const samples = Number(info & ((1n << 36n) - 1n))
	if (channels > 2 || sampleRate < 1 || sampleRate > 96_000 || bits < 4)
		return "invalid"
	let offset = 4
	for (;;) {
		if (offset + 4 > bytes.length) return "invalid"
		const header = view.getUint32(offset)
		const blockType = (header >>> 24) & 0x7f
		if (blockType === 127 || (offset !== 4 && blockType === 0))
			return "invalid"
		offset += 4 + (header & 0xffffff)
		if (offset > bytes.length) return "invalid"
		if (header & 0x80000000) break
	}
	if (
		offset + 2 > bytes.length ||
		bytes[offset] !== 0xff ||
		(bytes[offset + 1] & 0xfe) !== 0xf8
	)
		return "invalid"
	if (samples > sampleRate * audioUploadMaxSeconds) return "tooLong"
	// A zero sample count is allowed in a streamed FLAC file. FFmpeg still has to decode it completely.
	if (samples !== 0) return samples / sampleRate
}

function inputFormat(bytes: Uint8Array): InputFormat | undefined {
	if (matchesAscii(bytes, 0, "OggS")) {
		const body = 27 + bytes[26]
		if (bytes[body] === 1 && matchesAscii(bytes, body + 1, "vorbis"))
			return "vorbis"
		if (matchesAscii(bytes, body, "OpusHead")) return "opus"
		return
	}
	if (validWave(bytes)) return "wav"
	if (matchesAscii(bytes, 0, "fLaC")) return "flac"
	if (
		matchesAscii(bytes, 0, "ID3") ||
		(bytes[0] === 0xff && (bytes[1] & 0xe6) === 0xe2)
	)
		return "mp3"
}

/**
 * Spawn a fixed executable and arguments with bounded input, runtime and stdout.
 * Stderr is discarded so that arbitrary uploaded metadata is never logged and cannot block the process.
 */
async function runAudioTool(
	executable: string,
	args: string[],
	buffer: ArrayBuffer | ReadableStream<Uint8Array> | undefined,
	maxOutput: number,
	timeout: number
): Promise<Uint8Array<ArrayBuffer> | ToolFailure> {
	let child: Bun.Subprocess<"ignore", "pipe", "ignore">
	try {
		child = Bun.spawn([executable, ...args], {
			killSignal: "SIGKILL",
			stderr: "ignore",
			stdin:
				buffer instanceof ArrayBuffer
					? new Uint8Array(buffer)
					: (buffer ?? "ignore"),
			stdout: "pipe",
			timeout,
		})
	} catch {
		return "conversionFailed"
	}
	try {
		const output = await readLimited(new Response(child.stdout), maxOutput)
		if ((await child.exited) === 0) return output
		return child.signalCode ? "conversionFailed" : "invalid"
	} catch (err) {
		child.kill("SIGKILL")
		await child.exited.catch(() => undefined)
		return err instanceof TooLargeError ? "tooLarge" : "conversionFailed"
	}
}

const probeSchema = type({
	streams: type({
		"channels?": "number",
		codec_name: "string",
		codec_type: "string",
		"disposition?": type({ "attached_pic?": "number" }),
		"sample_rate?": "string",
	}).array(),
})

const supportedCodec = (
	format: Exclude<InputFormat, "vorbis">,
	codec: string
): boolean =>
	format === "wav" ? /^(pcm|adpcm)_/.test(codec) : codec === format

function probeChannels(
	output: Uint8Array,
	format: Exclude<InputFormat, "vorbis">
): number | undefined {
	const probe = probeSchema(JSON.parse(new TextDecoder().decode(output)))
	if (probe instanceof type.errors) return
	const streams = probe.streams.filter(
		stream => stream.codec_type === "audio"
	)
	if (streams.length !== 1) return
	// MP3 and FLAC album art is metadata, which is discarded. Do not accept arbitrary video or multiplexed audio.
	if (
		probe.streams.some(
			stream =>
				stream !== streams[0] &&
				((format !== "mp3" && format !== "flac") ||
					stream.codec_type !== "video" ||
					stream.disposition?.attached_pic !== 1)
		)
	)
		return
	const [stream] = streams
	const rate = Number(stream.sample_rate)
	if (
		!supportedCodec(format, stream.codec_name) ||
		(stream.channels !== 1 && stream.channels !== 2) ||
		!Number.isInteger(rate) ||
		rate < 1 ||
		rate > 96_000
	)
		return
	return stream.channels
}

async function encodeVorbis(
	ffmpeg: string,
	input: string[],
	inputBytes: ArrayBuffer | ReadableStream<Uint8Array> | undefined,
	channels: number,
	expectedDuration?: number,
	maxDuration = expectedDuration
): Promise<AudioUploadPreparation> {
	const converted = await runAudioTool(
		ffmpeg,
		[
			"-hide_banner",
			"-loglevel",
			"error",
			"-nostdin",
			"-xerror",
			"-max_alloc",
			"67108864",
			"-threads",
			"1",
			"-err_detect",
			"explode",
			...input,
			"-map",
			"0:a:0",
			"-vn",
			"-sn",
			"-dn",
			"-map_metadata",
			"-1",
			"-map_chapters",
			"-1",
			"-filter_threads",
			"1",
			"-af",
			`aresample=${outputSampleRate},asetpts=N/SR/TB`,
			"-threads",
			"1",
			"-c:a",
			"libvorbis",
			"-b:a",
			"128k",
			"-t",
			String(audioUploadMaxSeconds + 1),
			"-f",
			"ogg",
			"pipe:1",
		],
		inputBytes,
		audioUploadMaxBytes,
		conversionTimeout
	)
	if (typeof converted === "string") return { ok: false, reason: converted }
	const output = converted.buffer
	const result = await validateAudioUpload(output)
	if (!result.ok) return result
	if (
		converted[39] !== channels ||
		(expectedDuration !== undefined &&
			result.durationSeconds < expectedDuration - 1 / outputSampleRate) ||
		(maxDuration !== undefined &&
			result.durationSeconds > maxDuration + 1 / outputSampleRate)
	)
		return invalid
	return { bytes: output, ok: true }
}

async function convertMidi(
	buffer: ArrayBuffer
): Promise<AudioUploadPreparation> {
	const midi = inspectMidiUpload(buffer)
	if (!midi.ok) return midi
	const frames = Math.round(midi.durationSeconds * outputSampleRate)
	if (!frames) return invalid
	// Leave up to 2 seconds for the final note and reverb, without extending the upload limit.
	const maxFrames = Math.min(
		frames + 2 * outputSampleRate,
		audioUploadMaxSeconds * outputSampleRate
	)
	const ffmpeg = audioTool("ffmpeg")
	if (!ffmpeg) return { ok: false, reason: "unavailable" }
	const renderer = Bun.spawn(
		[
			process.execPath,
			"--no-install",
			"scripts/render-midi.ts",
			String(outputSampleRate),
			String(frames),
			String(maxFrames),
		],
		{
			killSignal: "SIGKILL",
			stderr: "ignore",
			stdin: midi.bytes,
			stdout: "pipe",
			timeout: conversionTimeout,
		}
	)
	try {
		const result = await encodeVorbis(
			ffmpeg,
			[
				"-protocol_whitelist",
				"pipe",
				"-f",
				"f32le",
				"-ar",
				String(outputSampleRate),
				"-ac",
				"2",
				"-i",
				"pipe:0",
			],
			renderer.stdout,
			2,
			frames / outputSampleRate,
			maxFrames / outputSampleRate
		)
		if (!result.ok) return result
		if (await renderer.exited)
			return { ok: false, reason: "conversionFailed" }
		return result
	} finally {
		if (renderer.exitCode === null && !renderer.signalCode)
			renderer.kill("SIGKILL")
		await renderer.exited
	}
}

/**
 * Retain compatible Vorbis byte-for-byte and convert MIDI, MP3, WAV, FLAC, and Ogg Opus to Vorbis.
 * The extra second of the duration guard ensures that overlong recordings are rejected before publication.
 */
export async function prepareAudioUpload(
	buffer: ArrayBuffer
): Promise<AudioUploadPreparation> {
	if (buffer.byteLength > audioUploadMaxBytes)
		return { ok: false, reason: "tooLarge" }
	const bytes = new Uint8Array(buffer)
	const format = matchesAscii(bytes, 0, "MThd") ? "midi" : inputFormat(bytes)
	if (!format) return invalid
	if (format === "vorbis") {
		const result = await validateAudioUpload(buffer)
		return result.ok ? { bytes: buffer, ok: true } : result
	}

	let expectedDuration: number | undefined
	if (format === "opus") {
		const opus = inspectOpusUpload(buffer)
		if (!opus.ok) return opus
		expectedDuration = opus.durationSeconds
	}
	if (format === "flac") {
		const duration = inspectFlac(buffer)
		if (typeof duration === "string") return { ok: false, reason: duration }
		expectedDuration = duration
	}
	if (conversions >= maxConversions)
		return { ok: false, reason: "conversionFailed" }
	conversions++
	let tempDir: string | undefined
	try {
		if (format === "midi") return await convertMidi(buffer)
		const ffprobe = audioTool("ffprobe")
		const ffmpeg = audioTool("ffmpeg")
		if (!ffprobe || !ffmpeg) return { ok: false, reason: "unavailable" }
		const demuxer = format === "opus" ? "ogg" : format
		let inputPath = "pipe:0"
		let inputBytes: ArrayBuffer | undefined = buffer
		if (format === "mp3")
			// MP3 demuxing needs seekable input to trim encoder padding at the end of a gapless stream.
			try {
				tempDir = await mkdtemp(join(tmpdir(), "mercury-audio-"))
				inputPath = join(tempDir, "audio.mp3")
				await writeFile(inputPath, new Uint8Array(buffer), {
					flag: "wx",
					mode: 0o600,
				})
				inputBytes = undefined
			} catch {
				return { ok: false, reason: "conversionFailed" }
			}
		const input = [
			"-protocol_whitelist",
			format === "mp3" ? "file,pipe" : "pipe",
			"-format_whitelist",
			demuxer,
			"-f",
			demuxer,
			"-i",
			inputPath,
		]
		const probe = await runAudioTool(
			ffprobe,
			[
				"-v",
				"error",
				"-max_alloc",
				"67108864",
				...input,
				"-show_entries",
				"stream=codec_type,codec_name,channels,sample_rate:stream_disposition=attached_pic",
				"-of",
				"json",
			],
			inputBytes,
			probeOutputLimit,
			probeTimeout
		)
		if (typeof probe === "string")
			return {
				ok: false,
				reason: probe === "tooLarge" ? "invalid" : probe,
			}
		const channels = probeChannels(probe, format)
		if (!channels) return invalid
		return await encodeVorbis(
			ffmpeg,
			input,
			inputBytes,
			channels,
			expectedDuration
		)
	} catch {
		return invalid
	} finally {
		if (tempDir)
			await rm(tempDir, { force: true, recursive: true }).catch(err =>
				console.error("Failed to remove temporary MP3 input", err)
			)
		conversions--
	}
}
