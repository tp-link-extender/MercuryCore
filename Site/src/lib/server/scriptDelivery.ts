import { scriptUploadMaxBytes } from "#lib/scriptUpload.ts"
import { fileVersionMatches, readAssetFile } from "#lib/server/assetDelivery.ts"

// Staff-created scripts were previously subject only to the general asset size limit.
const legacyMaxBytes = 20e6

interface ScriptRecord {
	fileVersion?: string | null
	type: number
	visibility: string
}

export const readScriptFile = (
	id: number,
	legacy = false
): Promise<Uint8Array<ArrayBuffer> | undefined> =>
	readAssetFile(id, legacy ? legacyMaxBytes : scriptUploadMaxBytes)

export const scriptVersionMatches = (
	bytes: Uint8Array,
	version?: string | null
): boolean => version != null && fileVersionMatches(bytes, version)

/** Pending legacy scripts cannot be reviewed without a versioned source upload. */
export const scriptReviewMatches = (
	asset: ScriptRecord | undefined,
	bytes: Uint8Array,
	expectedVersion: string
): boolean =>
	asset?.type === 5 &&
	asset.visibility === "Pending" &&
	asset.fileVersion === expectedVersion &&
	scriptVersionMatches(bytes, expectedVersion)

/** Legacy visible scripts pre-date versioned uploads. All other visible scripts require matching bytes. */
export const scriptDeliveryAllowed = (
	asset: ScriptRecord | undefined,
	bytes: Uint8Array
): boolean =>
	asset?.type === 5 &&
	asset.visibility === "Visible" &&
	(asset.fileVersion == null ||
		scriptVersionMatches(bytes, asset.fileVersion))
