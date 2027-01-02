import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AlreadyExistsError } from "surrealdb"
import {
	InsufficientPlaceFundsError,
	InvalidPlaceUploadError,
	isPlaceFileHeader,
	provisionBaseplate,
	reserveBaseplate,
	savePlaceUpload,
} from "./placeFile"

const bytes = (text: string) => new TextEncoder().encode(text)

// Empty version 0 place with an uncompressed parent table and end chunk.
function binaryPlace(): Uint8Array<ArrayBuffer> {
	const data = new Uint8Array(32 + 16 + 5 + 16 + 9)
	data.set(bytes("<roblox!"))
	data.set([0x89, 0xff, 13, 10, 26, 10], 8)
	data.set(bytes("PRNT"), 32)
	data[40] = 5
	data.set(bytes("END\0"), 53)
	data[61] = 9
	data.set(bytes("</roblox>"), 69)
	return data
}

describe("savePlaceUpload", () => {
	let root: string
	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), "mercury-upload-"))
		await Bun.write(`${root}/places/123`, "original", { createPath: true })
	})
	afterEach(async () => {
		await rm(root, { force: true, recursive: true })
	})

	// SvelteKit's remote form files report File.prototype without being native Blobs.
	const upload = (
		data: Uint8Array<ArrayBuffer>,
		size = data.length
	): Pick<Blob, "size" | "slice" | "stream"> => {
		const blob = new Blob([data])
		const lazyFile = {
			size,
			slice: blob.slice.bind(blob),
			stream: blob.stream.bind(blob),
			[Symbol.toStringTag]: "Blob",
		}
		return new Proxy(lazyFile, { getPrototypeOf: () => File.prototype })
	}

	test("publishing restores a missing place file", async () => {
		const data = binaryPlace()
		expect(await savePlaceUpload(456, upload(data), root)).toBe(true)
		expect(await Bun.file(`${root}/places/456`).bytes()).toEqual(data)
		expect((await readdir(`${root}/places`)).toSorted()).toEqual([
			"123",
			"456",
		])
	})

	test("preserves XML and binary bytes from a remote form", async () => {
		for (const data of [
			bytes('<roblox version="4"></roblox>'),
			bytes(
				'<?xml version="1.0"?>\n<roblox version="4"><Item/></roblox>'
			),
			bytes(
				'<roblox version="4"><ProtectedString name="Source">if key == &apos;&#27;&apos; then</ProtectedString></roblox>'
			),
			bytes(
				'<?xml version="1.0"?><roblox version="4"><string name="Control">&#x1b;</string></roblox>'
			),
			bytes('<roblox version="4"><string>\u0080</string></roblox>'),
			binaryPlace(),
		]) {
			expect(await savePlaceUpload(123, upload(data), root)).toBe(true)
			expect(await Bun.file(`${root}/places/123`).bytes()).toEqual(data)
		}
	})

	test("leaves validation of the place contents to Roblox", async () => {
		const badChunkLength = binaryPlace()
		badChunkLength[40] = 50
		for (const data of [
			bytes('<roblox version="4"><string>&#0;&#27;</string></roblox>'),
			bytes('<roblox version="4"><Item'),
			badChunkLength,
			binaryPlace().slice(0, -1),
		]) {
			expect(await savePlaceUpload(123, upload(data), root)).toBe(true)
			expect(await Bun.file(`${root}/places/123`).bytes()).toEqual(data)
		}
	})

	test("rejects invalid headers before creating any upload directory", async () => {
		const badSignature = binaryPlace()
		badSignature[9] = 0
		const badVersion = binaryPlace()
		badVersion[14] = 1
		for (const data of [
			bytes(""),
			bytes("<robloxBackup/>"),
			bytes('<?xml version="1.0"?><html><roblox version="4"/></html>'),
			bytes("<roblox!"),
			binaryPlace().slice(0, 31),
			badSignature,
			badVersion,
		])
			expect(
				await savePlaceUpload(123, upload(data), `${root}/invalid`)
			).toBe(false)
		expect(await readdir(root)).toEqual(["places"])
	})

	test("invalid and incomplete uploads leave the previous file intact", async () => {
		expect(
			await savePlaceUpload(123, upload(bytes("[object Blob]")), root)
		).toBe(false)
		const incomplete = savePlaceUpload(
			123,
			upload(bytes('<roblox version="4"></roblox>'), 40),
			root
		)
		expect(await incomplete.catch((err: unknown) => err)).toEqual(
			new Error("Incomplete place upload")
		)
		expect(await Bun.file(`${root}/places/123`).text()).toBe("original")
		expect(await readdir(`${root}/places`)).toEqual(["123"])
	})
})

describe("provisionBaseplate", () => {
	let root: string
	const save = (): Promise<void> => Promise.resolve()
	const purchase = (): Promise<"created"> => Promise.resolve("created")
	const failure = (error: unknown): unknown => error
	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), "mercury-place-"))
		await mkdir(`${root}/server/templates/2013`, { recursive: true })
	})
	afterEach(async () => {
		await rm(root, { force: true, recursive: true })
	})

	test("a refused registration leaves no template copy", async () => {
		await Bun.write(
			`${root}/server/templates/2013/baseplate.rbxl`,
			binaryPlace()
		)
		const result = await reserveBaseplate(
			"2013",
			async () => undefined,
			root
		)
		expect(result).toBeUndefined()
		expect(await readdir(`${root}/places`)).toEqual([])
	})

	for (const version of ["2013", "2016"] as const)
		test(`creates an independent ${version} place and protects existing files`, async () => {
			const path = `server/templates/${version}/baseplate.rbxl`
			const template = await Bun.file(`../data/${path}`).bytes()
			await Bun.write(`${root}/${path}`, template, { createPath: true })
			const id = await provisionBaseplate(
				version,
				save,
				purchase,
				save,
				root
			)
			const file = Bun.file(`${root}/places/${id}`)
			expect(await file.bytes()).toEqual(template)
			if (version === "2016")
				expect(await file.text()).toContain(
					'<bool name="FilteringEnabled">true</bool>'
				)
			await Bun.write(file, "edited")
			expect(await Bun.file(`${root}/${path}`).bytes()).toEqual(template)
			const next = await provisionBaseplate(
				version,
				save,
				purchase,
				save,
				root
			)
			expect(next).not.toBe(id)
			expect(await file.text()).toBe("edited")
			expect(await Bun.file(`${root}/places/${next}`).bytes()).toEqual(
				template
			)
		})

	test("missing and invalid templates do not allocate ownership", async () => {
		const allocate = mock(purchase)
		const create = () =>
			provisionBaseplate("2013", save, allocate, save, root)
		expect(await create().catch(failure)).toBeInstanceOf(Error)
		await Bun.write(
			`${root}/server/templates/2013/baseplate.rbxl`,
			"invalid"
		)
		expect(await create().catch(failure)).toBeInstanceOf(Error)
		expect(allocate).not.toHaveBeenCalled()
		expect(await readdir(`${root}/places`)).toEqual([])
	})

	test("a lost database reply keeps the file for the committed reservation", async () => {
		const data = binaryPlace()
		await Bun.write(`${root}/server/templates/2013/baseplate.rbxl`, data)
		const lost = new Error("connection lost after commit")
		const create = mock((_id: number) => Promise.reject(lost))
		const result = reserveBaseplate("2013", create, root)
		expect(await result.catch(failure)).toBe(lost)
		const [[id]] = create.mock.calls
		expect(await Bun.file(`${root}/places/${id}`).bytes()).toEqual(data)
	})

	test("an invalid upload leaves no reservation and never charges", async () => {
		await Bun.write(
			`${root}/server/templates/2013/baseplate.rbxl`,
			binaryPlace()
		)
		const allocate = mock(purchase)
		const create = mock(save)
		const result = provisionBaseplate(
			"2013",
			create,
			allocate,
			save,
			root,
			new Blob(["invalid"])
		)
		expect(await result.catch(failure)).toBeInstanceOf(
			InvalidPlaceUploadError
		)
		expect(create).not.toHaveBeenCalled()
		expect(allocate).not.toHaveBeenCalled()
		expect(await readdir(`${root}/places`)).toEqual([])
	})

	test("a rejected record leaves no file and never charges or deletes an existing record", async () => {
		await Bun.write(
			`${root}/server/templates/2013/baseplate.rbxl`,
			"<roblox>"
		)
		const allocate = mock(purchase)
		const discard = mock(save)
		const conflict = new AlreadyExistsError({
			kind: "AlreadyExists",
			message: "duplicate",
		})
		const create = () => Promise.reject(conflict)
		const result = provisionBaseplate(
			"2013",
			create,
			allocate,
			discard,
			root
		)
		expect(await result.catch(failure)).toBe(conflict)
		expect(allocate).not.toHaveBeenCalled()
		expect(discard).not.toHaveBeenCalled()
		expect(await readdir(`${root}/places`)).toEqual([])
	})

	for (const outcome of ["rejected", "unknown", "limit", "funds"] as const)
		test(`only a definitive refusal discards the place (outcome: ${outcome})`, async () => {
			await Bun.write(
				`${root}/server/templates/2013/baseplate.rbxl`,
				"<roblox>"
			)
			const create = mock((_id: number) => Promise.resolve())
			const discard = mock(save)
			const result = provisionBaseplate(
				"2013",
				create,
				() => Promise.resolve(outcome),
				discard,
				root
			)
			expect(await result.catch(failure)).toBeInstanceOf(
				outcome === "funds" ? InsufficientPlaceFundsError : Error
			)
			const [[id]] = create.mock.calls
			if (outcome !== "unknown") expect(discard).toHaveBeenCalledWith(id)
			else expect(discard).not.toHaveBeenCalled()
			expect(await readdir(`${root}/places`)).toEqual(
				outcome !== "unknown" ? [] : [String(id)]
			)
		})
})

describe("isPlaceFileHeader", () => {
	test("accepts binary and XML place files", () => {
		expect(isPlaceFileHeader(binaryPlace())).toBe(true)
		expect(
			isPlaceFileHeader(
				bytes('<?xml version="1.0"?><roblox version="4">')
			)
		).toBe(true)
		expect(isPlaceFileHeader(bytes("\uFEFF  <roblox version='4'>"))).toBe(
			true
		)
		expect(isPlaceFileHeader(bytes("<roblox>"))).toBe(true)
	})

	test("rejects other uploads", () => {
		expect(isPlaceFileHeader(bytes(""))).toBe(false)
		expect(isPlaceFileHeader(bytes("<html><body>hi</body></html>"))).toBe(
			false
		)
		expect(
			isPlaceFileHeader(bytes('<?xml version="1.0"?><html></html>'))
		).toBe(false)
		expect(isPlaceFileHeader(bytes("not a place"))).toBe(false)
		expect(isPlaceFileHeader(bytes("<roblox"))).toBe(false)
		expect(isPlaceFileHeader(bytes("<roblox!"))).toBe(false)
		expect(isPlaceFileHeader(bytes("<robloxBackup/>"))).toBe(false)
	})
})
