import { createHash } from "node:crypto"
import { meshUploadMaxBytes } from "#lib/meshUpload.ts"

/** Read a bounded snapshot so its bytes can be checked against the current moderation record. */
export async function readBoundedFile(
	path: string,
	maxBytes: number
): Promise<Uint8Array<ArrayBuffer> | undefined> {
	const file = Bun.file(path)
	try {
		if (!(await file.exists()) || file.size > maxBytes) return
		const bytes = new Uint8Array(
			await file.slice(0, maxBytes + 1).arrayBuffer()
		)
		if (bytes.length > 0 && bytes.length <= maxBytes) return bytes
	} catch (e) {
		if (
			typeof e !== "object" ||
			e === null ||
			!("code" in e) ||
			e.code !== "ENOENT"
		)
			throw e
	}
}

/** A versioned file must match both its bytes and the metadata being reviewed. */
export function assetVersionMatches(
	bytes: Uint8Array,
	storedVersion?: string | null,
	expectedVersion?: string | null
): boolean {
	if (
		expectedVersion != null &&
		expectedVersion !== (storedVersion ?? "legacy")
	)
		return false
	if (storedVersion == null) return true
	return fileVersionMatches(bytes, storedVersion)
}

export const readAssetFile = (
	id: number,
	maxBytes: number
): Promise<Uint8Array<ArrayBuffer> | undefined> =>
	readBoundedFile(`../data/assets/${id}`, maxBytes)

export const readMeshFile = (
	id: number
): Promise<Uint8Array<ArrayBuffer> | undefined> =>
	readAssetFile(id, meshUploadMaxBytes)

export const assetFileVersion = (bytes: Uint8Array): string =>
	createHash("sha256").update(bytes).digest("hex")

export const fileVersionMatches = (
	bytes: Uint8Array,
	version: string
): boolean => assetFileVersion(bytes) === version

/** Only visible legacy meshes can be downloaded without a versioned render ticket. */
export const meshRerenderAllowed = (
	{
		visibility,
		fileVersion,
	}: { visibility: string; fileVersion?: string | null },
	bytes: Uint8Array | undefined
): boolean =>
	bytes !== undefined &&
	(visibility === "Visible" ||
		(visibility === "Pending" && Boolean(fileVersion))) &&
	assetVersionMatches(bytes, fileVersion)
