import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtemp, rm, utimes, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileVersion } from "./images"

let dir = ""

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "images-"))
})

afterAll(async () => {
	await rm(dir, { force: true, recursive: true })
})

describe("fileVersion", () => {
	test("is 0 when there is no file", async () => {
		expect(await fileVersion(join(dir, "missing"))).toBe("0")
	})

	test("changes when the file is written", async () => {
		const path = join(dir, "icon")
		await writeFile(path, "first")
		const before = await fileVersion(path)
		await utimes(path, new Date(2020, 0, 1), new Date(2020, 0, 1))
		expect(await fileVersion(path)).not.toBe(before)
	})

	test("is the same until the file changes", async () => {
		const path = join(dir, "stable")
		await writeFile(path, "same")
		expect(await fileVersion(path)).toBe(await fileVersion(path))
	})
})
