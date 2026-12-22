import { mkdir, mkdtemp, realpath, rename, rm } from "node:fs/promises"
import { basename, dirname, join, resolve } from "node:path"
import { audioTool } from "#lib/server/audioTool.ts"

const version = "9.1"
const archiveRoot = `ffmpeg-${version}-essentials_build`
// Published asset checksum: https://github.com/GyanD/codexffmpeg/releases/expanded_assets/9.1
const checksum =
	"b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd"

async function sha256(path: string): Promise<string> {
	const hasher = new Bun.CryptoHasher("sha256")
	for await (const chunk of Bun.file(path).stream()) hasher.update(chunk)
	return hasher.digest("hex")
}

async function setup(): Promise<void> {
	process.chdir(resolve(import.meta.dir, ".."))
	const ffmpeg = audioTool("ffmpeg")
	const ffprobe = audioTool("ffprobe")
	if (ffmpeg && ffprobe) {
		console.log("FFmpeg and FFprobe are already available")
		return
	}
	if (
		(!ffmpeg && process.env.FFMPEG_BIN) ||
		(!ffprobe && process.env.FFPROBE_BIN)
	)
		throw new Error(
			"Correct or unset the unavailable FFMPEG_BIN or FFPROBE_BIN"
		)
	if (process.platform !== "win32")
		throw new Error(
			"Install FFmpeg with your package manager, for example zypper install ffmpeg, apt install ffmpeg or brew install ffmpeg."
		)

	const tar = Bun.which(
		join(process.env.SystemRoot ?? "C:/Windows", "System32", "tar.exe")
	)
	if (!tar) throw new Error("Windows tar.exe is required to extract FFmpeg")

	const toolsPath = resolve("../.tools")
	await mkdir(toolsPath, { recursive: true })
	const tools = await realpath(toolsPath)
	const destination = join(tools, "ffmpeg")
	const staging = await mkdtemp(join(tools, "ffmpeg-setup-"))
	try {
		const archive = join(staging, `${archiveRoot}.zip`)
		console.log(`Downloading FFmpeg ${version}`)
		const response = await fetch(
			`https://github.com/GyanD/codexffmpeg/releases/download/${version}/${archiveRoot}.zip`
		)
		if (!response.ok)
			throw new Error(`FFmpeg download failed (${response.status})`)
		await Bun.write(archive, response)
		if ((await sha256(archive)) !== checksum)
			throw new Error("FFmpeg archive checksum mismatch")

		const files = ["bin/ffmpeg.exe", "bin/ffprobe.exe", "LICENSE"]
		const extraction = Bun.spawn(
			[
				tar,
				"-xf",
				archive,
				"-C",
				staging,
				...files.map(file => `${archiveRoot}/${file}`),
			],
			{
				stderr: "inherit",
				stdout: "inherit",
			}
		)
		if ((await extraction.exited) !== 0)
			throw new Error("FFmpeg archive extraction failed")

		await mkdir(destination, { recursive: true })
		for (const file of files) {
			const source = join(staging, archiveRoot, file)
			const installed = join(destination, basename(file))
			if (
				(await Bun.file(installed).exists()) &&
				(await sha256(installed)) === (await sha256(source))
			)
				continue
			await rename(source, installed)
		}
		if (!audioTool("ffmpeg") || !audioTool("ffprobe"))
			throw new Error("FFmpeg installation could not be resolved")
		console.log(`FFmpeg ${version} installed in ${destination}`)
	} finally {
		const resolvedStaging = await realpath(staging)
		if (dirname(resolvedStaging) === tools)
			await rm(resolvedStaging, { force: true, recursive: true })
	}
}

await setup()
