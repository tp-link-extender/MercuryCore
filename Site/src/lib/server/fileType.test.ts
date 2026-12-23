import { describe, expect, test } from "bun:test"
import { isAudio, isImage, isMesh, isRobloxModel } from "./fileType"

const bytes = (text: string) => new TextEncoder().encode(text).buffer

// A 1x1 transparent PNG
const png = Uint8Array.from(
	atob(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lVo9WQAAAABJRU5ErkJggg=="
	),
	char => char.codePointAt(0) ?? 0
).buffer

describe("isMesh", () => {
	test("accepts the mesh header", () => {
		expect(isMesh(bytes("version 1.00"))).toBe(true)
	})

	test("rejects other content", () => {
		expect(isMesh(bytes("versio"))).toBe(false)
		expect(isMesh(bytes("<roblox version='4'>"))).toBe(false)
	})
})

describe("isRobloxModel", () => {
	test("accepts XML and binary models", () => {
		expect(isRobloxModel(bytes("<roblox version='4'>"))).toBe(true)
		expect(isRobloxModel(bytes("<roblox!"))).toBe(true)
		expect(isRobloxModel(bytes("version 1.00"))).toBe(false)
	})
})

describe("isAudio", () => {
	test("accepts Ogg streams", () => {
		expect(isAudio(bytes("OggS"))).toBe(true)
	})

	test("rejects other content", () => {
		expect(isAudio(bytes("RIFF"))).toBe(false)
		expect(isAudio(bytes("Ogg"))).toBe(false)
	})
})

describe("isImage", () => {
	test("accepts a PNG", async () => {
		const file = new File([png], "image.png", { type: "image/png" })
		expect(await isImage(file)).toBe(true)
	})

	test("rejects content that isn't an image", async () => {
		const file = new File([bytes("not an image")], "image.png", {
			type: "image/png",
		})
		expect(await isImage(file)).toBe(false)
	})
})
