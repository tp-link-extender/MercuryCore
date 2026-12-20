import { randomInt } from "node:crypto"
import { constants, copyFile, mkdir, rm } from "node:fs/promises"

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

/** Reserve the file without overwriting another place, then prepare its metadata before charging. */
export async function provisionBaseplate(
	version: "2013" | "2016",
	createRecord: (id: number) => Promise<void>,
	purchase: (id: number) => Promise<"created" | "rejected" | "unknown">,
	discardRecord: (id: number) => Promise<void>,
	root = "../data"
): Promise<number> {
	const directory = `${root}/places`
	await mkdir(directory, { recursive: true })
	const template = `${root}/server/templates/${version}/baseplate.rbxl`
	for (let attempt = 0; attempt < 5; attempt++) {
		const id = randomInt(100_000_000, 1_000_000_000)
		const path = `${directory}/${id}`
		try {
			await copyFile(template, path, constants.COPYFILE_EXCL)
		} catch (error) {
			if (
				error instanceof Error &&
				"code" in error &&
				error.code === "EEXIST"
			)
				continue
			throw error
		}

		try {
			if (!(await readPlaceFileFormat(Bun.file(path))))
				throw new Error("Invalid baseplate template")
			await createRecord(id)
		} catch (error) {
			await rm(path, { force: true })
			throw error
		}

		const result = await purchase(id)
		if (result === "created") return id
		if (result === "unknown")
			throw new Error(
				`Check Economy ownership before removing place ${id}`
			)

		await discardRecord(id)
		await rm(path, { force: true })
		throw new Error("Economy rejected place creation")
	}
	throw new Error("Could not reserve an unused place ID")
}
