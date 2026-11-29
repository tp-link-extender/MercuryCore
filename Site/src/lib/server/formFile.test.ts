import { describe, expect, test } from "bun:test"
import { type } from "arktype"
import { formFile } from "./formFile"

describe("formFile", () => {
	test("accepts a Blob-backed upload", () => {
		const blob = new Blob(["content"])

		expect(formFile(blob) === blob).toBe(true)
	})

	test("accepts a File", () => {
		const file = new File(["content"], "asset.txt")

		expect(formFile(file) === file).toBe(true)
	})

	test("rejects values that aren't uploads", () => {
		for (const value of [undefined, null, "content", 1, {}])
			expect(formFile(value)).toBeInstanceOf(type.errors)
	})
})
