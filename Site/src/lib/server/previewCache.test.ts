import { expect, test } from "bun:test"
import { mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PreviewCache, sweepPreviews } from "./previewCache.ts"

test("completed previews evict the least recently used result without taking active slots", async () => {
	const cache = new PreviewCache(2)
	const a = await cache.get("a", async () => "first")
	await cache.get("b", async () => "second")
	expect(await cache.get("a", async () => "never")).toBe(a)
	await cache.get("c", async () => "third")
	expect(await cache.get("a", async () => "never")).toBe(a)
	expect((await cache.get("b", async () => "new"))?.path).toBe("new")
})

test("duplicate requests share an active slot and failed requests can retry", async () => {
	const cache = new PreviewCache(1)
	const { promise, resolve } = Promise.withResolvers<string>()
	const first = cache.get("a", () => promise)
	const second = cache.get("a", async () => "never")
	expect(await cache.get("b", async () => "never")).toBeUndefined()
	resolve("render")
	expect(await first).toBe(await second)
	await expect(
		cache.get("b", () => Promise.reject(new Error("offline")))
	).rejects.toThrow("offline")
	const recovered = await cache.get("b", async () => "retry")
	expect(recovered?.path).toBe("retry")
	if (!recovered) throw new Error("Missing preview")
	cache.forget("b", recovered)
	expect((await cache.get("b", async () => "fresh"))?.path).toBe("fresh")
})

test("a fresh process removes expired preview files, preserving recent and unrelated files", async () => {
	const directory = await mkdtemp(join(tmpdir(), "mercury-preview-"))
	try {
		const id = "a".repeat(20)
		const old = new Date(Date.now() - 10 * 60_000)
		for (const name of [
			`${id}.png`,
			`${id}.scene`,
			`${id}.glb`,
			`${id}.txt`,
			"other.png",
		]) {
			const path = join(directory, name)
			await writeFile(path, "test")
			await utimes(path, old, old)
		}
		const fresh = `${"b".repeat(20)}.scene`
		await writeFile(join(directory, fresh), "test")
		await sweepPreviews(directory)
		expect((await readdir(directory)).sort()).toEqual([
			`${id}.txt`,
			fresh,
			"other.png",
		])
	} finally {
		await rm(directory, { force: true, recursive: true })
	}
})
