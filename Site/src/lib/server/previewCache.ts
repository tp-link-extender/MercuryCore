import { readdir, rm, stat } from "node:fs/promises"
import { join } from "node:path"
import { idRegex } from "#lib/paramTests.ts"

export const previewDirectory = "../data/previews"
const lifetime = 5 * 60_000

interface Preview {
	expires: number
	model?: Promise<void>
	path: string
}

/** Active jobs are shared by image and model requests. Only completed jobs are evictable. */
export class PreviewCache {
	private readonly active = new Map<string, Promise<Preview>>()
	private readonly ready = new Map<string, Preview>()

	constructor(private readonly capacity = 500) {}

	async get(
		key: string,
		start: () => Promise<string>
	): Promise<Preview | undefined> {
		const cached = this.ready.get(key)
		if (cached) {
			this.ready.delete(key)
			if (cached.expires > Date.now()) {
				this.ready.set(key, cached)
				return cached
			}
		}
		const pending = this.active.get(key)
		if (pending) return pending
		if (this.active.size >= this.capacity) return

		const job = start().then(path => ({
			expires: Date.now() + lifetime,
			path,
		}))
		this.active.set(key, job)
		try {
			const result = await job
			const oldest = this.ready.keys().next()
			if (this.ready.size >= this.capacity && !oldest.done)
				this.ready.delete(oldest.value)
			this.ready.set(key, result)
			return result
		} finally {
			this.active.delete(key)
		}
	}

	forget(key: string, preview: Preview): void {
		if (this.ready.get(key) === preview) this.ready.delete(key)
	}
}

// Include files from earlier processes. Allow time for a final read after eviction.
export async function sweepPreviews(
	directory = previewDirectory
): Promise<void> {
	const cutoff = Date.now() - lifetime - 60_000
	try {
		for (const file of await readdir(directory, { withFileTypes: true })) {
			if (
				!file.isFile() ||
				!idRegex.test(file.name.slice(0, 20)) ||
				![".png", ".scene", ".glb"].includes(file.name.slice(20))
			)
				continue
			const path = join(directory, file.name)
			const info = await stat(path).catch(err => {
				if (err.code !== "ENOENT") throw err
				return undefined
			})
			if (info && info.mtimeMs < cutoff) await rm(path, { force: true })
		}
	} catch (err) {
		if (err instanceof Error && "code" in err && err.code === "ENOENT")
			return
		throw err
	}
}
