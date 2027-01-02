import { randomInt } from "node:crypto"
import { constants, copyFile, mkdir, rename, rm } from "node:fs/promises"
import { resolve } from "node:path"
import {
	AlreadyExistsError,
	QueryError,
	ThrownError,
	ValidationError,
} from "surrealdb"

const binarySignature = Buffer.from(
	"<roblox!\u0089\u00FF\r\n\u001A\n",
	"latin1"
)
const binaryHeaderSize = 32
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

const publishing = new Set<number>()

/** Check the header and write the complete upload before replacing a place. Roblox handles deserialisation. */
export async function savePlaceUpload(
	id: number,
	file: PlaceUpload,
	root = "../data"
): Promise<boolean> {
	if (!(await readPlaceFileFormat(file))) return false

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

export class InvalidPlaceUploadError extends Error {
	override name = "InvalidPlaceUploadError"
}

const reservationRejected = (error: unknown): boolean =>
	error instanceof AlreadyExistsError ||
	error instanceof ThrownError ||
	error instanceof ValidationError ||
	(error instanceof QueryError &&
		(error.isTransactionConflict || error.isNotExecuted))

/** A lost reply can leave a committed reservation. Only remove the copy after a definite refusal. */
export async function reserveBaseplate<T>(
	version: "2013" | "2016",
	createRecord: (id: number) => Promise<T | undefined>,
	root = "../data",
	upload?: PlaceUpload
): Promise<T | undefined> {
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

		let recording = false
		try {
			if (!(await readPlaceFileFormat(Bun.file(path))))
				throw new Error("Invalid baseplate template")
			if (upload && !(await savePlaceUpload(id, upload, root)))
				throw new InvalidPlaceUploadError()
			recording = true
			const result = await createRecord(id)
			if (result !== undefined) return result
		} catch (error) {
			if (!recording || reservationRejected(error))
				await rm(path, { force: true })
			else
				console.error("Unconfirmed place reservation, keeping file", id)
			throw error
		}
		await rm(path, { force: true })
		return
	}
	throw new Error("Could not reserve an unused place ID")
}

/** Reserve the file without overwriting another place, then prepare its metadata before charging. */
export async function provisionBaseplate(
	version: "2013" | "2016",
	createRecord: (id: number) => Promise<void>,
	purchase: (
		id: number
	) => Promise<"created" | "rejected" | "unknown" | "limit" | "funds">,
	discardRecord: (id: number) => Promise<void>,
	root = "../data",
	upload?: PlaceUpload
): Promise<number> {
	const id = await reserveBaseplate(
		version,
		async placeId => {
			await createRecord(placeId)
			return placeId
		},
		root,
		upload
	)
	if (id === undefined) throw new Error("Failed to create place record")
	const result = await purchase(id)
	if (result === "created") return id
	if (result === "unknown")
		throw new Error(`Check Economy ownership before removing place ${id}`)

	await discardRecord(id)
	await rm(resolve(root, "places", String(id)), { force: true })
	if (result === "limit") throw new PlaceLimitReachedError()
	if (result === "funds") throw new InsufficientPlaceFundsError()
	throw new Error("Economy rejected place creation")
}

export class PlaceLimitReachedError extends Error {
	override name = "PlaceLimitReachedError"
}

export class InsufficientPlaceFundsError extends Error {
	override name = "InsufficientPlaceFundsError"
}
