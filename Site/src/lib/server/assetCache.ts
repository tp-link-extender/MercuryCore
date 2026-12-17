import { readdir, rm, stat } from "node:fs/promises"
import path from "node:path"

/** A deliberately large cap for the Open Cloud asset cache: 50 GiB. */
export const maxAssetCacheSize = 50 * 1024 ** 3

const isNotFound = (err: unknown): boolean =>
	err instanceof Error && "code" in err && err.code === "ENOENT"

interface CacheEntry {
	modified: number
	name: string
	size: number
}

/**
 * Evicts the least recently used cached assets in `directory` until their total size is at most `maxBytes`.
 * `keepName` is never deleted, so the asset that triggered the eviction survives even if the clock is odd.
 * @returns The number of files removed.
 */
export async function evictOldest(
	directory: string,
	maxBytes: number,
	keepName?: string
): Promise<number> {
	let names: string[]
	try {
		names = await readdir(directory)
	} catch (err) {
		if (isNotFound(err)) return 0
		throw err
	}

	const entries: CacheEntry[] = []
	for (const name of names) {
		if (!/^\d+$/.test(name)) continue

		try {
			const info = await stat(path.join(directory, name))
			if (!info.isFile()) continue
			entries.push({ modified: info.mtimeMs, name, size: info.size })
		} catch (err) {
			if (!isNotFound(err)) throw err
		}
	}

	let total = entries.reduce((sum, entry) => sum + entry.size, 0)
	if (total <= maxBytes) return 0

	entries.sort((a, b) => a.modified - b.modified)

	let removed = 0
	for (const entry of entries) {
		if (total <= maxBytes) break
		if (entry.name === keepName) continue

		try {
			await rm(path.join(directory, entry.name), { force: true })
			total -= entry.size
			removed++
		} catch (err) {
			if (!isNotFound(err)) throw err
		}
	}

	return removed
}
