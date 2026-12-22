import { delimiter, isAbsolute, join, resolve } from "node:path"

/** Resolve an audio executable from server-controlled locations only. */
export function audioTool(tool: "ffmpeg" | "ffprobe"): string | undefined {
	const configured =
		process.env[tool === "ffmpeg" ? "FFMPEG_BIN" : "FFPROBE_BIN"]
	if (configured)
		return isAbsolute(configured)
			? (Bun.which(configured) ?? undefined)
			: undefined

	const executable = process.platform === "win32" ? `${tool}.exe` : tool
	if (process.platform === "win32") {
		const bundled = Bun.which(resolve("../.tools/ffmpeg", executable))
		if (bundled) return bundled
	}

	// Skip empty and relative PATH entries, which would search the working directory.
	for (const directory of (process.env.PATH ?? "").split(delimiter)) {
		if (!isAbsolute(directory)) continue
		const found = Bun.which(join(directory, executable))
		if (found) return found
	}
}
