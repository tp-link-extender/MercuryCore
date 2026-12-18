import { describe, expect, test } from "bun:test"
import { mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { evictOldest } from "./assetCache"

const touch = async (file: string, time: Date) => {
	await writeFile(file, Buffer.alloc(10))
	await utimes(file, time, time)
}

describe("evictOldest", () => {
	test("deletes the oldest cached assets until the total fits", async () => {
		const directory = await mkdtemp(
			path.join(os.tmpdir(), "asset-cache-test-")
		)
		try {
			const day = (n: number) => new Date(2026, 0, n)
			await touch(path.join(directory, "1"), day(1))
			await touch(path.join(directory, "2"), day(2))
			await touch(path.join(directory, "3"), day(3))

			const removed = await evictOldest(directory, 20)

			expect(removed).toBe(1)
			expect((await readdir(directory)).toSorted()).toEqual(["2", "3"])
		} finally {
			await rm(directory, { force: true, recursive: true })
		}
	})

	test("never deletes the asset that triggered the eviction", async () => {
		const directory = await mkdtemp(
			path.join(os.tmpdir(), "asset-cache-test-")
		)
		try {
			await touch(path.join(directory, "1"), new Date(2026, 0, 1))
			await touch(path.join(directory, "2"), new Date(2026, 0, 2))

			const removed = await evictOldest(directory, 10, "1")

			expect(removed).toBe(1)
			expect(await readdir(directory)).toEqual(["1"])
		} finally {
			await rm(directory, { force: true, recursive: true })
		}
	})

	test("leaves non-asset files alone and handles a missing directory", async () => {
		const directory = await mkdtemp(
			path.join(os.tmpdir(), "asset-cache-test-")
		)
		try {
			await writeFile(path.join(directory, "README"), Buffer.alloc(100))
			await touch(path.join(directory, "1"), new Date(2026, 0, 1))

			expect(await evictOldest(directory, 5)).toBe(1)
			expect(await readdir(directory)).toEqual(["README"])
			expect(await evictOldest(path.join(directory, "missing"), 5)).toBe(
				0
			)
		} finally {
			await rm(directory, { force: true, recursive: true })
		}
	})
})
