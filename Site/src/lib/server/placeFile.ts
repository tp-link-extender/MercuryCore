import { randomInt } from "node:crypto"
import { constants, copyFile, mkdir, rename, rm } from "node:fs/promises"
import { resolve } from "node:path"
import { SaxesParser } from "saxes"

const binarySignature = Buffer.from(
	"<roblox!\u0089\u00FF\r\n\u001A\n",
	"latin1"
)
const binaryHeaderSize = 32
const chunkHeaderSize = 16
const endMarker = Buffer.from("</roblox>")
const headerSize = 4096
type PlaceFileFormat = "binary" | "xml"

function placeFileFormat(header: Buffer): PlaceFileFormat | undefined {
	if (
		header.length >= binaryHeaderSize &&
		binarySignature.equals(header.subarray(0, binarySignature.length))
	) {
		if (header.readUInt16LE(14) !== 0 || header.readBigUInt64LE(24) !== 0n)
			return
		const classes = header.readInt32LE(16)
		const instances = header.readInt32LE(20)
		if (
			classes >= 0 &&
			instances >= classes &&
			(classes > 0 || instances === 0)
		)
			return "binary"
		return
	}

	const xml = header.toString("utf8").trimStart()
	if (/^(?:<\?xml\s[^?]*\?>\s*)?<roblox(?=[\s/>])/.test(xml)) return "xml"
}

/** Whether the first bytes of an upload look like a Roblox place file: binary (`<roblox!`) or XML (`<roblox>`). */
export const isPlaceFileHeader = (bytes: Uint8Array): boolean =>
	placeFileFormat(Buffer.from(bytes.subarray(0, headerSize))) !== undefined

const readHeader = async (file: Pick<Blob, "slice">): Promise<Buffer> =>
	Buffer.from(await file.slice(0, headerSize).arrayBuffer())

/** Inspect the same header on upload and download without loading the entire file. */
export const readPlaceFileFormat = async (
	file: Pick<Blob, "slice">
): Promise<PlaceFileFormat | undefined> =>
	placeFileFormat(await readHeader(file))

type PlaceUpload = Pick<Blob, "size" | "slice" | "stream">

async function validXml(file: PlaceUpload, legacy = false): Promise<boolean> {
	// Older Roblox XML writers escape control characters which XML 1.0 forbids but XML 1.1 permits as character references.
	const parser = new SaxesParser(
		legacy
			? {
					defaultXMLVersion: "1.1",
					forceXMLVersion: true,
					position: false,
				}
			: { position: false }
	)
	const decoder = new TextDecoder("utf-8", { fatal: true })
	let root = false
	parser.on("doctype", () => {
		throw new Error("Unexpected document type")
	})
	parser.on("opentag", tag => {
		if (root) return
		if (tag.name !== "roblox" || tag.attributes.version !== "4")
			throw new Error("Invalid place root")
		root = true
	})
	let received = 0
	for await (const chunk of file.stream()) {
		received += chunk.byteLength
		try {
			parser.write(decoder.decode(chunk, { stream: true }))
		} catch {
			return false
		}
	}
	if (received !== file.size) throw new Error("Incomplete place upload")
	try {
		parser.write(decoder.decode()).close()
		return root
	} catch {
		return false
	}
}

/** Walk chunk boundaries without decompressing or allocating the declared payload sizes. */
async function validBinary(
	file: PlaceUpload,
	header: Buffer
): Promise<boolean> {
	const end = file.size - chunkHeaderSize - endMarker.length
	if (end < binaryHeaderSize + chunkHeaderSize) return false
	const footer = Buffer.from(await file.slice(end).arrayBuffer())
	if (
		footer.length !== chunkHeaderSize + endMarker.length ||
		footer.toString("latin1", 0, 4) !== "END\0" ||
		footer.readUInt32LE(4) !== 0 ||
		footer.readUInt32LE(8) !== endMarker.length ||
		footer.readUInt32LE(12) !== 0 ||
		!footer.subarray(chunkHeaderSize).equals(endMarker)
	)
		return false

	let classes = header.readInt32LE(16)
	// Version byte, instance count, then a child and parent reference per instance.
	const parentLength = 5 + 8 * header.readInt32LE(20)
	let parents = false
	let next = binaryHeaderSize
	let offset = 0
	const frame = Buffer.alloc(chunkHeaderSize)
	for await (const chunk of file.stream()) {
		const limit = offset + chunk.byteLength
		while (next < end && next < limit) {
			if (parents || next + chunkHeaderSize > end) return false
			// A chunk header may straddle multiple reads.
			const start = Math.max(offset, next)
			const stop = Math.min(limit, next + chunkHeaderSize)
			frame.set(
				chunk.subarray(start - offset, stop - offset),
				start - next
			)
			if (stop < next + chunkHeaderSize) break

			const tag = frame.toString("latin1", 0, 4)
			if (tag === "END\0" || frame.readUInt32LE(12) !== 0) return false
			const expanded = frame.readUInt32LE(8)
			if (tag === "INST") classes--
			if (tag === "PRNT") {
				if (expanded !== parentLength) return false
				parents = true
			}
			const length = frame.readUInt32LE(4) || expanded
			next += chunkHeaderSize + length
			if (next > end) return false
		}
		offset = limit
	}
	if (offset !== file.size) throw new Error("Incomplete place upload")
	return parents && classes === 0 && next === end
}

const publishing = new Set<number>()

/** Replace a place only after the entire upload has been written and checked. */
export async function savePlaceUpload(
	id: number,
	file: PlaceUpload,
	root = "../data"
): Promise<boolean> {
	const header = await readHeader(file)
	const format = placeFileFormat(header)
	if (!format) return false
	const valid =
		format === "binary"
			? await validBinary(file, header)
			: (await validXml(file)) || (await validXml(file, true))
	if (!valid) return false

	// Bun on Windows can report EEXIST for recursive mkdir with a leading "..".
	const directory = resolve(root, "places")
	const path = `${directory}/${id}`
	const temp = `${path}.${crypto.randomUUID()}.tmp`
	if (publishing.has(id)) throw new Error("A publish is already in progress")
	publishing.add(id)
	try {
		await mkdir(directory, { recursive: true })
		// Bun can stringify SvelteKit's lazy File proxy as "[object Blob]". Stream its bytes explicitly.
		const written = await Bun.write(temp, new Response(file.stream()))
		if (written !== file.size) throw new Error("Incomplete place upload")
		await rename(temp, path)
		return true
	} catch (err) {
		await rm(temp, { force: true }).catch(cleanupError =>
			console.error(
				"Failed to remove temporary place upload",
				temp,
				cleanupError
			)
		)
		throw err
	} finally {
		publishing.delete(id)
	}
}

/** Reserve the file without overwriting another place, then prepare its metadata before charging. */
export async function provisionBaseplate(
	version: "2013" | "2016",
	createRecord: (id: number) => Promise<void>,
	purchase: (
		id: number
	) => Promise<"created" | "rejected" | "unknown" | "limit">,
	discardRecord: (id: number) => Promise<void>,
	root = "../data"
): Promise<number> {
	const directory = resolve(root, "places")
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
		if (result === "limit") throw new PlaceLimitReachedError()
		throw new Error("Economy rejected place creation")
	}
	throw new Error("Could not reserve an unused place ID")
}

export class PlaceLimitReachedError extends Error {
	override name = "PlaceLimitReachedError"
}
