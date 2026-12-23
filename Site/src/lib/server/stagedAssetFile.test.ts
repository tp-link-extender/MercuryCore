import { afterEach, beforeEach, expect, test } from "bun:test"
import { rejects } from "node:assert/strict"
import { createHash } from "node:crypto"
import {
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	isPublishingAsset,
	publishNewStagedAssets,
	publishStagedAsset,
	stageAsset,
	withAssetPublication,
	withStagedAsset,
} from "./stagedAssetFile.ts"

let root: string
const bytes = new TextEncoder().encode("new audio")
const version = createHash("sha256").update(bytes).digest("hex")

const replaceAssetFile = (
	id: number,
	buffer: ArrayBuffer,
	updateVersion: (version: string) => Promise<boolean>,
	assetRoot: string,
	restoreVersion?: (version: string) => Promise<boolean>
): Promise<boolean> =>
	withStagedAsset(
		buffer,
		staged => publishStagedAsset(id, staged, updateVersion, restoreVersion),
		assetRoot
	)

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "assetFile-"))
})

afterEach(async () => {
	await rm(root, { force: true, recursive: true })
})

test("stages complete bytes and their hash before publishing an asset", async () => {
	await withStagedAsset(
		bytes.buffer,
		async staged => {
			expect(staged.version).toBe(version)
			const files = await readdir(join(root, "assets"))
			expect(files).toHaveLength(1)
			expect(files[0]).toMatch(/^\.asset-.+\.tmp$/)
			expect(await readFile(join(root, "assets", files[0]))).toEqual(
				Buffer.from(bytes)
			)
			await staged.publish(1)
		},
		root
	)
	expect(await readdir(join(root, "assets"))).toEqual(["1"])
	expect(await readFile(join(root, "assets", "1"))).toEqual(
		Buffer.from(bytes)
	)
})

test("a retry can reuse only an identical published file and cannot delete it", async () => {
	await withStagedAsset(
		bytes.buffer,
		async staged => {
			const path = join(root, "assets", "1")
			const assets = [{ id: 1, resume: true, staged }]
			await rejects(
				publishNewStagedAssets(assets, () =>
					Promise.reject(new Error("lost acknowledgement"))
				),
				/lost acknowledgement/
			)
			expect(
				await publishNewStagedAssets(assets, () =>
					Promise.resolve(false)
				)
			).toBe(false)
			expect(await readFile(path)).toEqual(Buffer.from(bytes))
			expect(
				await publishNewStagedAssets(assets, () =>
					Promise.resolve(true)
				)
			).toBe(true)
			await writeFile(path, "different")
			await rejects(
				publishNewStagedAssets(assets, () => Promise.resolve(true)),
				{ code: "EEXIST" }
			)
			expect(await readFile(path, "utf8")).toBe("different")
		},
		root
	)
})

test("removes an unpublished staged file when source or metadata creation fails", async () => {
	await rejects(
		withStagedAsset(
			bytes.buffer,
			() => Promise.reject(new Error("Economy unavailable")),
			root
		),
		/Economy unavailable/
	)
	expect(await readdir(join(root, "assets"))).toEqual([])
})

test("records the new version before atomically replacing old bytes", async () => {
	const directory = join(root, "assets")
	await mkdir(directory)
	const file = join(directory, "1")
	await writeFile(file, "old audio")
	expect(
		await replaceAssetFile(
			1,
			bytes.buffer,
			async hash => {
				expect(hash).toBe(version)
				expect(await readFile(file, "utf8")).toBe("old audio")
				return true
			},
			root
		)
	).toBe(true)
	expect(await readFile(file)).toEqual(Buffer.from(bytes))
	expect(await readdir(directory)).toEqual(["1"])
})

test("does not replace bytes when metadata has changed concurrently", async () => {
	const directory = join(root, "assets")
	await mkdir(directory)
	const file = join(directory, "1")
	await writeFile(file, "old audio")
	expect(
		await replaceAssetFile(
			1,
			bytes.buffer,
			async () => {
				expect(isPublishingAsset(1)).toBe(true)
				expect(await readFile(file, "utf8")).toBe("old audio")
				return false
			},
			root
		)
	).toBe(false)
	expect(isPublishingAsset(1)).toBe(false)
	expect(await readFile(file, "utf8")).toBe("old audio")
	expect(await readdir(directory)).toEqual(["1"])
})

test("stages binary mesh bytes and their hash alongside other package files before creation", async () => {
	const mesh = new Uint8Array([0, 1, 2, 255])
	const first = await stageAsset(mesh.buffer, root)
	try {
		const second = await stageAsset(bytes.buffer, root)
		try {
			expect(first.version).toBe(
				createHash("sha256").update(mesh).digest("hex")
			)
			expect(await readdir(join(root, "assets"))).toHaveLength(2)
			expect(
				await publishNewStagedAssets(
					[
						{ id: 1, staged: first },
						{ id: 2, staged: second },
					],
					async () => {
						expect(isPublishingAsset(1)).toBe(true)
						expect(isPublishingAsset(2)).toBe(true)
						expect(
							await readFile(join(root, "assets", "1"))
						).toEqual(Buffer.from(mesh))
						expect(
							await readFile(join(root, "assets", "2"))
						).toEqual(Buffer.from(bytes))
						return true
					}
				)
			).toBe(true)
		} finally {
			await second.dispose()
		}
	} finally {
		await first.dispose()
	}
	expect(isPublishingAsset(1)).toBe(false)
	expect(isPublishingAsset(2)).toBe(false)
	expect(await readdir(join(root, "assets"))).toEqual(["1", "2"])
})

test("a failed package publish preserves an existing file and removes only newly published files", async () => {
	await withStagedAsset(
		bytes.buffer,
		async first => {
			await withStagedAsset(
				bytes.buffer,
				async second => {
					const existing = join(root, "assets", "2")
					await writeFile(existing, "existing")
					await rejects(
						publishNewStagedAssets(
							[
								{ id: 1, staged: first },
								{ id: 2, staged: second },
							],
							() =>
								Promise.reject(
									new Error("Creation must not be called")
								)
						),
						/EEXIST/
					)
					expect(await readFile(existing, "utf8")).toBe("existing")
				},
				root
			)
		},
		root
	)
	expect(await readdir(join(root, "assets"))).toEqual(["2"])
})

test("a definite database rejection removes newly published files", async () => {
	await withStagedAsset(
		bytes.buffer,
		async staged => {
			expect(
				await publishNewStagedAssets([{ id: 1, staged }], () =>
					Promise.resolve(false)
				)
			).toBe(false)
		},
		root
	)
	expect(await readdir(join(root, "assets"))).toEqual([])
})

test("prevents overlapping asset replacements for the same asset", async () => {
	const started = Promise.withResolvers<void>()
	const release = Promise.withResolvers<void>()
	const first = replaceAssetFile(
		1,
		bytes.buffer,
		async () => {
			started.resolve()
			await release.promise
			return true
		},
		root
	)
	await started.promise
	try {
		expect(
			await replaceAssetFile(
				1,
				bytes.buffer,
				() =>
					Promise.reject(
						new Error(
							"Concurrent replacement should never reach the database"
						)
					),
				root
			)
		).toBe(false)
	} finally {
		release.resolve()
		await first
	}
	expect(await readdir(join(root, "assets"))).toEqual(["1"])
})

test("initial publication and replacement share the same asset guard", async () => {
	const started = Promise.withResolvers<void>()
	const release = Promise.withResolvers<void>()
	const first = withStagedAsset(
		bytes.buffer,
		staged =>
			publishStagedAsset(1, staged, async () => {
				started.resolve()
				await release.promise
				return true
			}),
		root
	)
	await started.promise
	try {
		expect(
			await replaceAssetFile(
				1,
				bytes.buffer,
				() =>
					Promise.reject(
						new Error("Replacement must not run during creation")
					),
				root
			)
		).toBe(false)
	} finally {
		release.resolve()
		await first
	}
	expect(await readdir(join(root, "assets"))).toEqual(["1"])
})

test("a render callback waits for replacement before checking its active task", async () => {
	const started = Promise.withResolvers<void>()
	const release = Promise.withResolvers<void>()
	let checked = false
	const replacement = replaceAssetFile(
		1,
		bytes.buffer,
		async () => {
			started.resolve()
			await release.promise
			return true
		},
		root
	)
	await started.promise
	const callback = withAssetPublication(
		1,
		async () => {
			checked = true
			expect(await readFile(join(root, "assets", "1"))).toEqual(
				Buffer.from(bytes)
			)
			return true
		},
		true
	)
	try {
		expect(checked).toBe(false)
	} finally {
		release.resolve()
		await replacement
		await callback
	}
	expect(checked).toBe(true)
})

test("cleans up and permits retry after an atomic replacement fails", async () => {
	const directory = join(root, "assets")
	const file = join(directory, "1")
	await mkdir(file, { recursive: true })
	let restored = false
	await rejects(
		replaceAssetFile(
			1,
			bytes.buffer,
			() => Promise.resolve(true),
			root,
			failedVersion => {
				expect(isPublishingAsset(1)).toBe(true)
				expect(failedVersion).toBe(version)
				restored = true
				return Promise.resolve(true)
			}
		)
	)
	expect(restored).toBe(true)
	expect(await readdir(directory)).toEqual(["1"])
	await rm(file, { recursive: true })
	expect(
		await replaceAssetFile(
			1,
			bytes.buffer,
			() => Promise.resolve(true),
			root
		)
	).toBe(true)
	expect(await readFile(file)).toEqual(Buffer.from(bytes))
})
