import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { fileVersionMatches } from "#lib/server/assetDelivery.ts"
import { audioResponse, audioVersionMatches } from "./audioDelivery.ts"

const bytes = new Uint8Array([0, 1, 2, 3, 4, 5])
const request = (range?: string, method = "GET"): Request =>
	new Request("http://localhost/api/audio/123456789", {
		headers: range === undefined ? {} : { Range: range },
		method,
	})

describe("audio playback", () => {
	test("responds with raw audio and prevents caching", async () => {
		const result = audioResponse(request(), bytes)
		expect(result.status).toBe(200)
		expect(result.headers.get("Content-Type")).toBe("audio/ogg")
		expect(result.headers.get("Content-Length")).toBe("6")
		expect(result.headers.get("Accept-Ranges")).toBe("bytes")
		expect(result.headers.get("Cache-Control")).toBe("private, no-store")
		expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes)
	})

	test.each([
		["bytes=1-3", "bytes 1-3/6", [1, 2, 3]],
		["bytes=3-", "bytes 3-5/6", [3, 4, 5]],
		["bytes=-2", "bytes 4-5/6", [4, 5]],
		["bytes=4-20", "bytes 4-5/6", [4, 5]],
		["bytes=-20", "bytes 0-5/6", [0, 1, 2, 3, 4, 5]],
	])("supports %s", async (range, contentRange, expected) => {
		const result = audioResponse(request(range), bytes)
		expect(result.status).toBe(206)
		expect(result.headers.get("Content-Range")).toBe(contentRange)
		expect(result.headers.get("Content-Length")).toBe(
			String(expected.length)
		)
		expect([...new Uint8Array(await result.arrayBuffer())]).toEqual(
			expected
		)
	})

	test.each(["bytes=6-", "bytes=-0"])(
		"rejects unsatisfiable range %s",
		range => {
			const result = audioResponse(request(range), bytes)
			expect(result.status).toBe(416)
			expect(result.headers.get("Content-Range")).toBe("bytes */6")
			expect(result.body).toBeNull()
		}
	)

	test.each(["bytes=4-2", "bytes=-", "bytes=0-1,4-5", "items=0-1"])(
		"ignores unsupported or invalid range %s",
		range => {
			const result = audioResponse(request(range), bytes)
			expect(result.status).toBe(200)
			expect(result.headers.get("Content-Length")).toBe("6")
		}
	)

	test("returns only metadata in response to a HEAD", () => {
		const result = audioResponse(request("bytes=1-2", "HEAD"), bytes)
		expect(result.status).toBe(200)
		expect(result.headers.get("Content-Length")).toBe("6")
		expect(result.body).toBeNull()
	})

	test("ignores a range with If-Range as this response lacks validators", () => {
		const ranged = request("bytes=1-2")
		ranged.headers.set("If-Range", '"etag"')
		expect(audioResponse(ranged, bytes).status).toBe(200)
	})
})

describe("audio delivery versions", () => {
	const version = createHash("sha256").update(bytes).digest("hex")

	test("accepts matching content, including an explicit preview version", () => {
		expect(audioVersionMatches(bytes, version)).toBe(true)
		expect(audioVersionMatches(bytes, version, version)).toBe(true)
	})

	test("rejects changed bytes or a stale preview version", () => {
		expect(audioVersionMatches(new Uint8Array([1]), version)).toBe(false)
		expect(audioVersionMatches(bytes, version, "different")).toBe(false)
		expect(audioVersionMatches(bytes, version, "legacy")).toBe(false)
	})

	test("preserves unversioned audio and version-checks legacy previews", () => {
		expect(audioVersionMatches(bytes)).toBe(true)
		expect(audioVersionMatches(bytes, null, "legacy")).toBe(true)
		expect(audioVersionMatches(bytes, null, version)).toBe(false)
	})
})

test("versioned mesh bytes must match their SHA256", () => {
	const version = createHash("sha256").update(bytes).digest("hex")
	expect(fileVersionMatches(bytes, version)).toBe(true)
	expect(fileVersionMatches(new Uint8Array([7]), version)).toBe(false)
})
