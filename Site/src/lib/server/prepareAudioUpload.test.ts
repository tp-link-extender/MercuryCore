import { expect, test } from "bun:test"
import { OggVorbisDecoder } from "@wasm-audio-decoders/ogg-vorbis"
import { audioUploadMaxBytes, audioUploadMaxSeconds } from "#lib/audioUpload.ts"
import { audioTone, hasFfmpeg } from "./audioTestTone.ts"
import { audioTool } from "./audioTool.ts"
import { validateAudioUpload } from "./audioUpload.ts"
import { inspectMidiUpload } from "./midiUpload.ts"
import { prepareAudioUpload } from "./prepareAudioUpload.ts"

const hasConverter = hasFfmpeg && Boolean(audioTool("ffprobe"))
const testWithFfmpeg = test.skipIf(!hasFfmpeg)
const testWithConverter = test.skipIf(!hasConverter)
const invalid = { ok: false, reason: "invalid" } as const

/** An original PCM WAV tone or silence generated entirely in memory. */
function wave(
	seconds: number,
	channels = 1,
	toneSeconds = 0,
	rate = 8_000
): ArrayBuffer {
	const samples = Math.round(rate * seconds)
	const size = samples * channels * 2
	const buffer = new ArrayBuffer(44 + size)
	const bytes = new Uint8Array(buffer)
	const view = new DataView(buffer)
	const encoder = new TextEncoder()
	bytes.set(encoder.encode("RIFF"), 0)
	view.setUint32(4, size + 36, true)
	bytes.set(encoder.encode("WAVEfmt "), 8)
	view.setUint32(16, 16, true)
	view.setUint16(20, 1, true)
	view.setUint16(22, channels, true)
	view.setUint32(24, rate, true)
	view.setUint32(28, rate * channels * 2, true)
	view.setUint16(32, channels * 2, true)
	view.setUint16(34, 16, true)
	bytes.set(encoder.encode("data"), 36)
	view.setUint32(40, size, true)
	for (let i = 0; i < Math.min(samples, toneSeconds * rate); i++)
		for (let channel = 0; channel < channels; channel++)
			view.setInt16(
				44 + (i * channels + channel) * 2,
				Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8_000),
				true
			)
	return buffer
}

function setFlacSampleCount(buffer: ArrayBuffer, count: number): void {
	const view = new DataView(buffer)
	const mask = (1n << 36n) - 1n
	view.setBigUint64(18, (view.getBigUint64(18) & ~mask) | BigInt(count))
}

testWithFfmpeg("valid Vorbis passes through byte-for-byte", async () => {
	const input = await audioTone("vorbis")
	const result = await prepareAudioUpload(input)
	if (!result.ok) throw new Error("Vorbis should pass through")
	expect(result.bytes).toBe(input)
})

test("rejects invalid and oversized input before conversion", async () => {
	expect(await prepareAudioUpload(new ArrayBuffer(10))).toEqual(invalid)
	expect(
		await prepareAudioUpload(new ArrayBuffer(audioUploadMaxBytes + 1))
	).toEqual({
		ok: false,
		reason: "tooLarge",
	})
	expect(await prepareAudioUpload(wave(0.1).slice(0, -1))).toEqual(invalid)
	expect(
		await prepareAudioUpload(new TextEncoder().encode("fLaC").buffer)
	).toEqual(invalid)
})

testWithFfmpeg("rejects a corrupt Vorbis stream", async () => {
	const vorbis = await audioTone("vorbis")
	new Uint8Array(vorbis)[100] ^= 1
	expect(await prepareAudioUpload(vorbis)).toEqual(invalid)
})

testWithFfmpeg(
	"rejects malformed, truncated and chained Opus before conversion",
	async () => {
		const opus = await audioTone("opus")
		expect(await prepareAudioUpload(opus.slice(0, -1))).toEqual(invalid)
		const chained = new Uint8Array(opus.byteLength * 2)
		chained.set(new Uint8Array(opus))
		chained.set(new Uint8Array(opus), opus.byteLength)
		expect(await prepareAudioUpload(chained.buffer)).toEqual(invalid)
		new Uint8Array(opus)[100] ^= 1
		expect(await prepareAudioUpload(opus)).toEqual(invalid)
	}
)

for (const { name, input } of [
	{ input: () => audioTone("mp3"), name: "MP3" },
	{ input: () => audioTone("opus"), name: "Ogg Opus" },
	{ input: () => audioTone("flac"), name: "FLAC" },
	{
		input: () => Promise.resolve(wave(0.2, 2, 0.2)),
		name: "stereo PCM WAV",
	},
])
	testWithConverter(
		`${name} is transcoded into valid Ogg Vorbis`,
		async () => {
			const buffer = await input()
			const result = await prepareAudioUpload(buffer)
			if (!result.ok)
				throw new Error(`Conversion failed: ${result.reason}`)
			expect(result.bytes).not.toBe(buffer)
			const validation = await validateAudioUpload(result.bytes)
			if (!validation.ok)
				throw new Error("Expected valid converted Vorbis")
			expect(validation.durationSeconds).toBeCloseTo(0.2, 3)
			expect(new Uint8Array(result.bytes)[39]).toBe(
				name === "stereo PCM WAV" ? 2 : 1
			)
		}
	)

testWithConverter(
	"converts FLAC with attached cover art and a known sample count",
	async () => {
		const buffer = await audioTone("flac", 0.2, true)
		setFlacSampleCount(buffer, 8_820)
		const result = await prepareAudioUpload(buffer)
		if (!result.ok) throw new Error(`Conversion failed: ${result.reason}`)
		expect(await validateAudioUpload(result.bytes)).toEqual({
			durationSeconds: 0.2,
			ok: true,
		})
	}
)

testWithConverter(
	"rejects truncated FLAC data and a complete-frame sample count mismatch",
	async () => {
		const buffer = await audioTone("flac", 1.2)
		expect(await prepareAudioUpload(buffer.slice(0, -1))).toEqual(invalid)
		const executable = audioTool("ffprobe")
		if (!executable) throw new Error("FFprobe is unavailable")
		const probe = Bun.spawn(
			[
				executable,
				"-v",
				"error",
				"-f",
				"flac",
				"-i",
				"pipe:0",
				"-show_packets",
				"-show_entries",
				"packet=pos",
				"-of",
				"csv=p=0",
			],
			{ stderr: "ignore", stdin: new Uint8Array(buffer), stdout: "pipe" }
		)
		const positions = (await new Response(probe.stdout).text())
			.trim()
			.split(/\r?\n/)
			.map(Number)
		if (await probe.exited) throw new Error("FLAC probing failed")
		const lastFrame = positions.at(-1)
		if (!lastFrame || !Number.isInteger(lastFrame))
			throw new Error("Expected final frame boundary")
		// A complete frame is missing, which can look like EOF to the decoder. The STREAMINFO sample count must still match.
		setFlacSampleCount(buffer, 52_920)
		expect(await prepareAudioUpload(buffer.slice(0, lastFrame))).toEqual(
			invalid
		)
	}
)

testWithConverter(
	"rejects a FLAC declaring more than six minutes",
	async () => {
		const buffer = await audioTone("flac")
		setFlacSampleCount(buffer, audioUploadMaxSeconds * 44_100 + 1)
		expect(await prepareAudioUpload(buffer)).toEqual({
			ok: false,
			reason: "tooLong",
		})
	}
)

testWithConverter(
	"rejects audio longer than six minutes without keeping a clipped result",
	async () => {
		expect(
			await prepareAudioUpload(wave(audioUploadMaxSeconds + 0.1))
		).toEqual({
			ok: false,
			reason: "tooLong",
		})
	},
	90_000
)

testWithConverter(
	"converts exactly six minutes with a tone and trailing silence, including intermediate granule rounding",
	async () => {
		const result = await prepareAudioUpload(
			wave(audioUploadMaxSeconds, 1, 1, 16_000)
		)
		if (!result.ok) throw new Error(`Conversion failed: ${result.reason}`)
		expect(await validateAudioUpload(result.bytes)).toEqual({
			durationSeconds: audioUploadMaxSeconds,
			ok: true,
		})
	},
	90_000
)

test.skipIf(hasConverter)(
	"reports when conversion tools are unavailable",
	async () => {
		expect(await prepareAudioUpload(wave(0.1))).toEqual({
			ok: false,
			reason: "unavailable",
		})
	}
)

function midi(...tracks: number[][]): ArrayBuffer {
	const bytes = new Uint8Array(
		14 + tracks.reduce((sum, track) => sum + 8 + track.length, 0)
	)
	const view = new DataView(bytes.buffer)
	const encoder = new TextEncoder()
	bytes.set(encoder.encode("MThd"))
	view.setUint32(4, 6)
	view.setUint16(8, tracks.length === 1 ? 0 : 1)
	view.setUint16(10, tracks.length)
	view.setUint16(12, 1)
	let offset = 14
	for (const events of tracks) {
		bytes.set(encoder.encode("MTrk"), offset)
		view.setUint32(offset + 4, events.length)
		bytes.set(events, offset + 8)
		offset += events.length + 8
	}
	return bytes.buffer
}

const trackEnd = [0xff, 0x2f, 0]
const note = [0, 0x90, 60, 100, 1, 60, 0]

test("rejects MIDI track counts that FluidSynth cannot play reliably", async () => {
	const tracks = Array.from({ length: 256 }, () => [1, ...trackEnd])
	tracks[0] = [...note, 0, ...trackEnd]
	expect(inspectMidiUpload(midi(...tracks.slice(0, 127))).ok).toBe(true)
	for (const count of [128, 256])
		expect(
			await prepareAudioUpload(midi(...tracks.slice(0, count)))
		).toEqual(invalid)
})

async function renderMidi(input: ArrayBuffer): Promise<Float32Array[]> {
	const result = await prepareAudioUpload(input)
	if (!result.ok) throw new Error(`MIDI conversion failed: ${result.reason}`)
	const decoder = new OggVorbisDecoder()
	await decoder.ready
	try {
		const { channelData, sampleRate } = await decoder.decodeFile(
			new Uint8Array(result.bytes)
		)
		expect(sampleRate).toBe(48_000)
		expect(channelData).toHaveLength(2)
		return channelData
	} finally {
		decoder.free()
	}
}

testWithFfmpeg(
	"renders percussion on the final tick and the release of a held note",
	async () => {
		for (const events of [[1, 0x99, 38, 100], note]) {
			const channels = await renderMidi(midi([...events, 0, ...trackEnd]))
			for (const channel of channels) {
				expect(channel.length).toBeLessThanOrEqual(120_000)
				expect(
					channel
						.subarray(24_000)
						.some(value => Math.abs(value) > 0.001)
				).toBe(true)
			}
		}
	}
)

testWithFfmpeg(
	"keeps an exact 6-minute MIDI within the limit even with a release",
	async () => {
		const result = await prepareAudioUpload(
			midi([0x85, 0x4f, ...note.slice(1), 0, ...trackEnd])
		)
		if (!result.ok)
			throw new Error(`MIDI conversion failed: ${result.reason}`)
		expect(await validateAudioUpload(result.bytes)).toEqual({
			durationSeconds: audioUploadMaxSeconds,
			ok: true,
		})
	},
	90_000
)

testWithFfmpeg(
	"renders MIDI with running status and tempo changes into audible stereo Vorbis",
	async () => {
		// At 1 tick per quarter note, the first tick lasts 0.5 s and the second lasts 1 s.
		const input = midi(
			[
				0,
				0xf7,
				1,
				0xf8,
				1,
				0xff,
				0x51,
				3,
				0x0f,
				0x42,
				0x40,
				0,
				...trackEnd,
			],
			[0, 0xf0, 1, 0x7e, 0, 0xf7, 2, 0x7f, 0xf7, ...note, 1, ...trackEnd]
		)
		for (const channel of await renderMidi(input)) {
			expect(channel.length).toBeGreaterThanOrEqual(72_000)
			expect(channel.length).toBeLessThanOrEqual(168_000)
			expect(channel.some(sample => Math.abs(sample) > 0.001)).toBe(true)
		}
	}
)

test("checks the MIDI duration before rendering at the default and final conductor tempos", async () => {
	expect(inspectMidiUpload(midi([0x85, 0x50, ...trackEnd]))).toMatchObject({
		durationSeconds: audioUploadMaxSeconds,
		ok: true,
	})
	for (const bytes of [
		midi([0x85, 0x51, ...trackEnd]),
		midi(
			[120, 0xff, 0x51, 3, 0x0f, 0x42, 0x40, 0, ...trackEnd],
			[0x83, 0x25, ...trackEnd]
		),
	])
		expect(await prepareAudioUpload(bytes)).toEqual({
			ok: false,
			reason: "tooLong",
		})
})

test("accepts complete and split SysEx messages, standalone escapes, and unknown 7-bit metadata", () => {
	for (const events of [
		[0, 0xf0, 3, 0x7e, 0x7f, 0xf7],
		[0, 0xf0, 1, 0x7e, 0, 0xf7, 2, 0x7f, 0xf7],
		[0, 0xf7, 1, 0xf8],
		[0, 0xff, 0x70, 0],
		[0, 0xff, 0x58, 4, 4, 2, 24, 8],
	])
		expect(
			inspectMidiUpload(midi([...events, ...note, 0, ...trackEnd])).ok
		).toBe(true)
})

test("rejects malformed metadata and unfinished or interrupted SysEx messages", async () => {
	for (const events of [
		[0, 0xff, 0x80, 0],
		[0, 0xff, 0x58, 0],
		[0, 0xff, 0x51, 2, 1, 2],
		[0, 0xff, 0x59, 1, 0],
		[0, 0xf0, 2, 0x7e, 0x7f],
		[0, 0xf0, 1, 0x7e, 0, 0xf7, 1, 0x7f],
		[0, 0xf0, 1, 0x7e, ...note, 0, 0xf7, 1, 0xf7],
		[0, 0xf0, 1, 0x7e, 0, 0xf0, 1, 0xf7],
	])
		expect(
			await prepareAudioUpload(midi([...events, 1, ...trackEnd]))
		).toEqual(invalid)
})

test.skipIf(hasFfmpeg)(
	"never stores raw MIDI when FFmpeg is unavailable",
	async () => {
		expect(
			await prepareAudioUpload(midi([...note, 0, ...trackEnd]))
		).toEqual({
			ok: false,
			reason: "unavailable",
		})
	}
)

test("rejects truncated MIDI events and missing track endings", async () => {
	for (const events of [
		[],
		[0, 0xff, 0x2f],
		[0, 0xff, 1, 0],
		[0, 1, 2],
		[0, 0xff, 0x2f, 0, 1],
	])
		expect(await prepareAudioUpload(midi(events))).toEqual(invalid)
})
