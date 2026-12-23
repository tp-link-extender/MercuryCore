import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { imageResponse } from "./imageResponse"

let dir = ""
let file: Bun.BunFile

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "imageResponse-"))
	const path = join(dir, "image.png")
	await Bun.write(path, "not really a png")
	file = Bun.file(path)
})

afterAll(async () => {
	await rm(dir, { force: true, recursive: true })
})

const get = (headers: HeadersInit = {}) =>
	new Request("https://example.com/image", { headers })

describe("imageResponse", () => {
	test("responds with the file and its validators", async () => {
		const res = imageResponse(get(), file)
		expect(res.status).toBe(200)
		expect(res.headers.get("cache-control")).toBe("private, no-cache")
		expect(res.headers.get("etag")).toBe(
			`"${file.size}-${file.lastModified}"`
		)
		expect(await res.text()).toBe("not really a png")
	})

	test("responds with 304 and no body when the ETag matches", async () => {
		const etag = `"${file.size}-${file.lastModified}"`
		const res = imageResponse(get({ "If-None-Match": etag }), file)
		expect(res.status).toBe(304)
		expect(res.headers.get("etag")).toBe(etag)
		expect(await res.text()).toBe("")
	})

	test("accepts weak, listed and wildcard ETags", () => {
		const etag = `"${file.size}-${file.lastModified}"`
		for (const value of [`W/${etag}`, `"other", ${etag}`, "*"])
			expect(
				imageResponse(get({ "If-None-Match": value }), file).status
			).toBe(304)
	})

	test("lets a versioned image be cached for good", () => {
		const res = imageResponse(get(), file, { immutable: true })
		expect(res.headers.get("cache-control")).toBe(
			"private, max-age=31536000, immutable"
		)
	})

	test("lets an unversioned image be kept for a bounded time", () => {
		const res = imageResponse(get(), file, { maxAge: 300 })
		expect(res.headers.get("cache-control")).toBe("private, max-age=300")
	})

	test("prefers immutable over a bounded max-age", () => {
		const res = imageResponse(get(), file, { immutable: true, maxAge: 300 })
		expect(res.headers.get("cache-control")).toBe(
			"private, max-age=31536000, immutable"
		)
	})

	test("still responds with 304 under a bounded max-age", async () => {
		const etag = `"${file.size}-${file.lastModified}"`
		const res = imageResponse(get({ "If-None-Match": etag }), file, {
			maxAge: 300,
		})
		expect(res.status).toBe(304)
		expect(res.headers.get("cache-control")).toBe("private, max-age=300")
		expect(await res.text()).toBe("")
	})

	test("responds with the file when the ETag differs", () => {
		const res = imageResponse(get({ "If-None-Match": '"stale"' }), file)
		expect(res.status).toBe(200)
	})
})
