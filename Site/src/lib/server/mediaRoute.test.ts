import { describe, expect, test } from "bun:test"
import { isMediaRoute } from "./mediaRoute"

describe("isMediaRoute", () => {
	test("accepts media routes", () => {
		expect(isMediaRoute("/admin/asset/thumbnail")).toBe(true)
		expect(isMediaRoute("/asset/avatar")).toBe(true)
		expect(isMediaRoute("/thumbs/avatar.ashx")).toBe(true)
		expect(isMediaRoute("/api/avatar/someone")).toBe(true)
		expect(isMediaRoute("/api/avatar/someone-body")).toBe(true)
		expect(isMediaRoute("/place/12/some-place/icon")).toBe(true)
		expect(isMediaRoute("/place/12/some-place/thumbnail/0")).toBe(true)
		expect(isMediaRoute("/studio/places/123456789/thumbnail")).toBe(true)
		expect(isMediaRoute("/catalog/12/a-hat/icon")).toBe(true)
		expect(isMediaRoute("/assets/icon")).toBe(true)
		expect(isMediaRoute("/assets/favicon")).toBe(true)
		expect(isMediaRoute("/favicon.ico")).toBe(true)
	})

	test("accepts only audio asset playback paths", () => {
		expect(isMediaRoute("/api/audio/123456789")).toBe(true)
		for (const path of [
			"/api/audio",
			"/api/audio/",
			"/api/audio/12345678",
			"/api/audio/1234567890",
			"/api/audio/not-an-asset",
			"/api/audio/123456789/extra",
			"/admin/api/audio/123456789",
		])
			expect(isMediaRoute(path)).toBe(false)
	})

	test("rejects pages and other routes", () => {
		expect(isMediaRoute("/")).toBe(false)
		expect(isMediaRoute("/catalog/12/a-hat")).toBe(false)
		expect(isMediaRoute("/catalog/12/a-hat/settings")).toBe(false)
		expect(isMediaRoute("/place/12/some-place")).toBe(false)
		expect(isMediaRoute("/place/12/some-place/settings")).toBe(false)
		expect(isMediaRoute("/studio/places")).toBe(false)
		expect(isMediaRoute("/asset/avatar/extra")).toBe(false)
		expect(isMediaRoute("/api/avatar")).toBe(false)
		expect(isMediaRoute("/api/avatar/someone/extra")).toBe(false)
		expect(isMediaRoute("/assets/icon/extra")).toBe(false)
	})

	test("rejects paths that only contain a media route", () => {
		expect(isMediaRoute("/admin/api/avatar/someone")).toBe(false)
		expect(isMediaRoute("/catalog/12/a-hat/icon/extra")).toBe(false)
	})
})
