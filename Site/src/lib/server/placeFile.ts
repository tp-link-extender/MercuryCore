const binaryPlaceMagic = "<roblox!"

const decoder = new TextDecoder("utf-8", { fatal: false })

const stripBom = (text: string): string =>
	text.codePointAt(0) === 0xfeff ? text.slice(1) : text

/** Whether the first bytes of an upload look like a Roblox place file: binary (`<roblox!`) or XML (`<roblox>`). */
export function isPlaceFileHeader(bytes: Uint8Array): boolean {
	if (bytes.length < binaryPlaceMagic.length) return false

	const text = stripBom(decoder.decode(bytes.subarray(0, 4096))).trimStart()
	const lower = text.toLowerCase()
	if (lower.startsWith(binaryPlaceMagic)) return true
	if (lower.startsWith("<roblox")) return true
	return lower.startsWith("<?xml") && lower.includes("<roblox")
}

/** Reads only the start of an upload and checks that it is a place file. */
export async function isPlaceFile(file: File): Promise<boolean> {
	if (file.size === 0) return false
	return isPlaceFileHeader(
		new Uint8Array(await file.slice(0, 4096).arrayBuffer())
	)
}
