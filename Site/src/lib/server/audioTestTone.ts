import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { audioTool } from "./audioTool.ts"

const formats = Object.freeze({
	flac: { codec: "flac", format: "flac", rate: 44_100, seconds: 0.2 },
	mp3: { codec: "libmp3lame", format: "mp3", rate: 44_100, seconds: 0.2 },
	opus: { codec: "libopus", format: "ogg", rate: 48_000, seconds: 0.2 },
	vorbis: { codec: "libvorbis", format: "ogg", rate: 22_050, seconds: 2.1 },
})

export const hasFfmpeg = Boolean(audioTool("ffmpeg"))
const samples = new Map<string, Promise<ArrayBuffer>>()

async function generateTone(
	format: keyof typeof formats,
	seconds: number,
	cover: boolean
): Promise<ArrayBuffer> {
	const executable = audioTool("ffmpeg")
	if (!executable) throw new Error("FFmpeg is unavailable")
	const settings = formats[format]
	const args = [
		"-hide_banner",
		"-loglevel",
		"error",
		"-f",
		"lavfi",
		"-i",
		`sine=frequency=440:sample_rate=${settings.rate}:duration=${seconds}`,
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
		settings.codec,
		"-metadata",
		"title=Test tone",
		"-f",
		settings.format
	)

	// MP3 must be seekable for FFmpeg to write the Xing gapless playback metadata.
	const directory =
		format === "mp3"
			? await mkdtemp(join(tmpdir(), "audioTestTone-"))
			: undefined
	const output = directory ? join(directory, "tone.mp3") : "pipe:1"
	try {
		const child = Bun.spawn([executable, ...args, output], {
			stderr: "inherit",
			stdout: "pipe",
		})
		const buffer = await new Response(child.stdout).arrayBuffer()
		if (await child.exited) throw new Error(`${format} generation failed`)
		return directory ? await Bun.file(output).arrayBuffer() : buffer
	} finally {
		if (directory) await rm(directory, { force: true, recursive: true })
	}
}

/** Keep the generated sample private, returning a fresh copy for tests that mutate it. */
export async function audioTone(
	format: keyof typeof formats,
	seconds = formats[format].seconds,
	cover = false
): Promise<ArrayBuffer> {
	const key = `${format}/${seconds}/${cover}`
	const sample = samples.get(key) ?? generateTone(format, seconds, cover)
	samples.set(key, sample)
	return (await sample).slice(0)
}
