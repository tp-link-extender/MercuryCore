const binaryPlaceMagic = "<roblox!"
const headerSize = 4096
type PlaceFileFormat = "binary" | "xml"

const decoder = new TextDecoder()

function placeFileFormat(bytes: Uint8Array): PlaceFileFormat | undefined {
	if (bytes.length < binaryPlaceMagic.length) return

	// TextDecoder removes the UTF-8 BOM. Check the binary signature before the shared Roblox prefix.
	const header = decoder
		.decode(bytes.subarray(0, headerSize))
		.trimStart()
		.toLowerCase()
	if (header.startsWith(binaryPlaceMagic)) return "binary"
	if (
		header.startsWith("<roblox") ||
		(header.startsWith("<?xml") && header.includes("<roblox"))
	)
		return "xml"
}

/** Whether the first bytes of an upload look like a Roblox place file: binary (`<roblox!`) or XML (`<roblox>`). */
export const isPlaceFileHeader = (bytes: Uint8Array): boolean =>
	placeFileFormat(bytes) !== undefined

/** Inspect the same header on upload and download without loading the entire file. */
export async function readPlaceFileFormat(
	file: Blob
): Promise<PlaceFileFormat | undefined> {
	const header = await file.slice(0, headerSize).arrayBuffer()
	return placeFileFormat(new Uint8Array(header))
}

export const isPlaceFile = async (file: File): Promise<boolean> =>
	(await readPlaceFileFormat(file)) !== undefined
