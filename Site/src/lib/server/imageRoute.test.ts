import { describe, expect, test } from "bun:test"
import { isImageRoute } from "./imageRoute"

describe("isImageRoute", () => {
	test("accepts image routes", () => {
		expect(isImageRoute("/admin/asset/thumbnail")).toBe(true)
		expect(isImageRoute("/api/avatar/someone")).toBe(true)
		expect(isImageRoute("/api/avatar/someone-body")).toBe(true)
		expect(isImageRoute("/place/12/some-place/icon")).toBe(true)
		expect(isImageRoute("/place/12/some-place/thumbnail/0")).toBe(true)
		expect(isImageRoute("/studio/places/123456789/thumbnail")).toBe(true)
		expect(isImageRoute("/catalog/12/a-hat/icon")).toBe(true)
		expect(isImageRoute("/assets/icon")).toBe(true)
		expect(isImageRoute("/assets/favicon")).toBe(true)
		expect(isImageRoute("/favicon.ico")).toBe(true)
	})

	test("rejects pages and other routes", () => {
		expect(isImageRoute("/")).toBe(false)
		expect(isImageRoute("/catalog/12/a-hat")).toBe(false)
		expect(isImageRoute("/catalog/12/a-hat/settings")).toBe(false)
		expect(isImageRoute("/place/12/some-place")).toBe(false)
		expect(isImageRoute("/place/12/some-place/settings")).toBe(false)
		expect(isImageRoute("/studio/places")).toBe(false)
		expect(isImageRoute("/api/avatar")).toBe(false)
		expect(isImageRoute("/api/avatar/someone/extra")).toBe(false)
		expect(isImageRoute("/assets/icon/extra")).toBe(false)
	})

	test("rejects paths that only contain an image route", () => {
		expect(isImageRoute("/admin/api/avatar/someone")).toBe(false)
		expect(isImageRoute("/catalog/12/a-hat/icon/extra")).toBe(false)
	})
})
