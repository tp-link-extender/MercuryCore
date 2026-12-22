import { expect, test } from "bun:test"
import { audioUploadMaxBytes, audioUploadMaxSeconds } from "#lib/audioUpload.ts"
import { audioTool } from "./audioTool.ts"
import { validateAudioUpload } from "./audioUpload.ts"
import { prepareAudioUpload } from "./prepareAudioUpload.ts"

const fixture = (name: string): Promise<ArrayBuffer> =>
	Bun.file(`${import.meta.dir}/fixtures/${name}`).arrayBuffer()
const hasConverter = Boolean(audioTool("ffmpeg") && audioTool("ffprobe"))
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

/** Generate original FLAC audio in memory, optionally with an attached picture. */
async function flac(seconds = 0.2, cover = false): Promise<ArrayBuffer> {
	const executable = audioTool("ffmpeg")
	if (!executable) throw new Error("FFmpeg is unavailable")
	const args = [
		"-hide_banner",
		"-loglevel",
		"error",
		"-f",
		"lavfi",
		"-i",
		`sine=frequency=440:sample_rate=44100:duration=${seconds}`,
	]
	if (cover)
		args.push(
			"-f",
			"lavfi",
			"-i",
			"color=c=black:s=16x16:r=25:d=0.04",
			"-map",
			"0:a:0",
			"-map",
			"1:v:0",
			"-c:v",
			"png",
			"-disposition:v",
			"attached_pic"
		)
	args.push(
		"-c:a",
		"flac",
		"-metadata",
		"title=Test tone",
		"-f",
		"flac",
		"pipe:1"
	)
	const child = Bun.spawn([executable, ...args], {
		stderr: "ignore",
		stdout: "pipe",
	})
	const buffer = await new Response(child.stdout).arrayBuffer()
	if (await child.exited) throw new Error("FLAC generation failed")
	return buffer
}

function setFlacSampleCount(buffer: ArrayBuffer, count: number): void {
	const view = new DataView(buffer)
	const mask = (1n << 36n) - 1n
	view.setBigUint64(18, (view.getBigUint64(18) & ~mask) | BigInt(count))
}

test("valid Vorbis passes through byte-for-byte", async () => {
	const input = await fixture("audio-tone.ogg")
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
	const vorbis = await fixture("audio-tone.ogg")
	new Uint8Array(vorbis)[100] ^= 1
	expect(await prepareAudioUpload(vorbis)).toEqual(invalid)
})

test("rejects malformed, truncated and chained Opus before conversion", async () => {
	const opus = await fixture("audio-opus.ogg")
	expect(await prepareAudioUpload(opus.slice(0, -1))).toEqual(invalid)
	const chained = new Uint8Array(opus.byteLength * 2)
	chained.set(new Uint8Array(opus))
	chained.set(new Uint8Array(opus), opus.byteLength)
	expect(await prepareAudioUpload(chained.buffer)).toEqual(invalid)
	new Uint8Array(opus)[100] ^= 1
	expect(await prepareAudioUpload(opus)).toEqual(invalid)
})

for (const { name, input } of [
	{ input: () => fixture("audio-mp3.mp3"), name: "MP3" },
	{ input: () => fixture("audio-opus.ogg"), name: "Ogg Opus" },
	{ input: () => flac(), name: "FLAC" },
	{
		input: () => Promise.resolve(wave(0.2, 2, 0.2)),
		name: "stereo PCM WAV",
	},
])
	test.skipIf(!hasConverter)(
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

test.skipIf(!hasConverter)(
	"converts FLAC with attached cover art and a known sample count",
	async () => {
		const buffer = await flac(0.2, true)
		setFlacSampleCount(buffer, 8_820)
		const result = await prepareAudioUpload(buffer)
		if (!result.ok) throw new Error(`Conversion failed: ${result.reason}`)
		expect(await validateAudioUpload(result.bytes)).toEqual({
			durationSeconds: 0.2,
			ok: true,
		})
	}
)

test.skipIf(!hasConverter)(
	"rejects truncated FLAC data and a complete-frame sample count mismatch",
	async () => {
		const buffer = await flac(1.2)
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

test.skipIf(!hasConverter)(
	"rejects a FLAC declaring more than six minutes",
	async () => {
		const buffer = await flac(0.2)
		setFlacSampleCount(buffer, audioUploadMaxSeconds * 44_100 + 1)
		expect(await prepareAudioUpload(buffer)).toEqual({
			ok: false,
			reason: "tooLong",
		})
	}
)

test.skipIf(!hasConverter)(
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

test.skipIf(!hasConverter)(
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
