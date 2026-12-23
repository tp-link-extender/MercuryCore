import { constants } from "node:fs"
import { copyFile, mkdir, rename, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import {
	assetFileVersion,
	fileVersionMatches,
	readBoundedFile,
} from "./assetDelivery.ts"

export interface StagedAsset {
	dispose(): Promise<void>
	publish(id: number): Promise<void>
	publishNew(id: number, resume?: boolean): Promise<boolean>
	removePublished(id: number): Promise<void>
	version: string
}

/** Prepare a complete, hashed file before changing the asset's Economy or database records. */
export async function stageAsset(
	buffer: ArrayBuffer,
	root = "../data"
): Promise<StagedAsset> {
	const directory = resolve(root, "assets")
	const temp = resolve(directory, `.asset-${crypto.randomUUID()}.tmp`)
	const bytes = new Uint8Array(buffer)
	const version = assetFileVersion(bytes)
	const dispose = (): Promise<void> =>
		rm(temp, { force: true }).catch(error =>
			console.error("Failed to remove temporary asset upload", error)
		)
	await mkdir(directory, { recursive: true })
	try {
		await writeFile(temp, bytes, { flag: "wx" })
	} catch (error) {
		await dispose()
		throw error
	}
	return {
		dispose,
		publish: id => rename(temp, resolve(directory, String(id))),
		async publishNew(id, resume) {
			const path = resolve(directory, String(id))
			try {
				await copyFile(temp, path, constants.COPYFILE_EXCL)
				return true
			} catch (error) {
				// An ambiguous database failure leaves the original copy in place. Never overwrite or discard it.
				if (
					resume &&
					error instanceof Error &&
					"code" in error &&
					error.code === "EEXIST"
				) {
					const existing = await readBoundedFile(path, bytes.length)
					if (existing && fileVersionMatches(existing, version))
						return false
				}
				throw error
			}
		},
		removePublished: id =>
			rm(resolve(directory, String(id)), { force: true }).catch(error =>
				console.error("Failed to remove unpublished asset file", error)
			),
		version,
	}
}

export async function withStagedAsset<T>(
	buffer: ArrayBuffer,
	operation: (asset: StagedAsset) => Promise<T>,
	root = "../data"
): Promise<T> {
	const staged = await stageAsset(buffer, root)
	try {
		return await operation(staged)
	} finally {
		await staged.dispose()
	}
}

const publishing = new Map<number, Promise<void>>()

export const isPublishingAsset = (id: number): boolean => publishing.has(id)

/** Share the publication guard with thumbnail callbacks for model assets. */
export const withAssetPublication = (
	id: number,
	operation: () => Promise<boolean>,
	wait = false
): Promise<boolean> => withAssetPublications([id], operation, wait)

async function withAssetPublications(
	ids: number[],
	operation: () => Promise<boolean>,
	wait = false
): Promise<boolean> {
	while (true) {
		const active = ids
			.map(id => publishing.get(id))
			.find(promise => promise !== undefined)
		if (!active) break
		if (!wait) return false
		await active
	}
	const lock = Promise.withResolvers<void>()
	for (const id of ids) publishing.set(id, lock.promise)
	try {
		return await operation()
	} finally {
		for (const id of ids) publishing.delete(id)
		lock.resolve()
	}
}

/** Commit new moderation metadata before atomically replacing the previous file. */
export const publishStagedAsset = (
	id: number,
	staged: StagedAsset,
	updateVersion: (version: string) => Promise<boolean>,
	restoreVersion?: (version: string) => Promise<boolean>
): Promise<boolean> =>
	withAssetPublication(id, async () => {
		if (!(await updateVersion(staged.version))) return false
		try {
			await staged.publish(id)
		} catch (error) {
			if (restoreVersion)
				try {
					if (!(await restoreVersion(staged.version)))
						console.error(
							"Asset replacement failed and its metadata changed",
							id
						)
				} catch (restoreError) {
					console.error(
						"Failed to restore asset metadata after replacement failed",
						restoreError
					)
				}
			throw error
		}
		return true
	})

/** New Economy IDs have no previous files, so publish their files before exposing database records. */
export const publishNewStagedAssets = (
	assets: { id: number; staged: StagedAsset; resume?: boolean }[],
	create: () => Promise<boolean>
): Promise<boolean> =>
	withAssetPublications(
		assets.map(({ id }) => id),
		async () => {
			const published: typeof assets = []
			const discard = async (): Promise<void> => {
				for (const { id, staged } of published)
					await staged.removePublished(id)
			}
			try {
				for (const asset of assets)
					if (await asset.staged.publishNew(asset.id, asset.resume))
						published.push(asset)
			} catch (error) {
				await discard()
				throw error
			}
			// A thrown database request may already have committed; only a definite rejection permits removal.
			if (await create()) return true
			await discard()
			return false
		}
	)
