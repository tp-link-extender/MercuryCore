import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test"
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { isPlaceFileHeader, provisionBaseplate } from "./placeFile"

const bytes = (text: string) => new TextEncoder().encode(text)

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

	test("a record failure leaves no file and never charges or deletes an existing record", async () => {
		await Bun.write(
			`${root}/server/templates/2013/baseplate.rbxl`,
			"<roblox>"
		)
		const allocate = mock(purchase)
		const discard = mock(save)
		const conflict = new Error("duplicate")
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

	for (const outcome of ["rejected", "unknown"] as const)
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
			expect(await result.catch(failure)).toBeInstanceOf(Error)
			const [[id]] = create.mock.calls
			if (outcome === "rejected") expect(discard).toHaveBeenCalledWith(id)
			else expect(discard).not.toHaveBeenCalled()
			expect(await readdir(`${root}/places`)).toEqual(
				outcome === "rejected" ? [] : [String(id)]
			)
		})
})

describe("isPlaceFileHeader", () => {
	test("accepts binary and XML place files", () => {
		expect(
			isPlaceFileHeader(bytes("<roblox!\u0089\u00FF\r\n\u001A\n"))
		).toBe(true)
		expect(isPlaceFileHeader(bytes('<?xml version="1.0"?><roblox'))).toBe(
			true
		)
		expect(isPlaceFileHeader(bytes("\uFEFF  <roblox!rest"))).toBe(true)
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
	})
})
