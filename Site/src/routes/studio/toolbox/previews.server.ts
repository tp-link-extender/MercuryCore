import sharp from "sharp"
import { assetRowsOf } from "#lib/server/db/catalog.ts"
import { assetThumbnailPath, fileVersion } from "#lib/server/images.ts"

// Qt 4 cannot display WebP. Keep thumbnails inside the authorised page and below Studio's 4 MB reply limit.
async function png(path: string): Promise<string> {
	const bytes = await sharp(path, { limitInputPixels: 4096 * 4096 })
		.resize(128, 128, { background: "transparent", fit: "contain" })
		.png()
		.toBuffer()
	return `data:image/png;base64,${bytes.toString("base64")}`
}

const icons = new Map<string, Promise<string>>()
function staticIcon(name: "audio" | "script" | "dots"): Promise<string> {
	const cached = icons.get(name)
	if (cached) return cached
	const icon = png(`static/${name}.png`).catch((err: unknown) => {
		icons.delete(name)
		throw err
	})
	icons.set(name, icon)
	return icon
}

interface PreviewAsset {
	fileVersion?: string
	iconVersion: string
	id: number
	visibility?: string
}

async function thumbnail(asset: PreviewAsset): Promise<string | undefined> {
	if (asset.visibility && asset.visibility !== "Visible") return
	const path = assetThumbnailPath(asset.id, asset.fileVersion)
	const image = await png(path).catch(() => undefined)
	// Decals and legacy thumbnails can be replaced at the same path.
	if (
		!image ||
		(!asset.fileVersion && (await fileVersion(path)) !== asset.iconVersion)
	)
		return
	return image
}

export async function withPreviews<T extends PreviewAsset>(
	assets: T[],
	type: number
): Promise<(T & { preview: string })[]> {
	if (assets.length === 0) return []
	if (type === 3 || type === 5) {
		const preview = await staticIcon(type === 3 ? "audio" : "script")
		return assets.map(asset => ({ ...asset, preview }))
	}

	const images = await Promise.all(assets.map(thumbnail))
	// Recheck the whole page after reading the bytes, before embedding any user content.
	const rows = await assetRowsOf(assets.map(asset => asset.id))
	const current = new Map(rows.map(row => [row.id, row]))
	return Promise.all(
		assets.map(async (asset, index) => {
			const row = current.get(asset.id)
			const visible =
				row?.visibility === "Visible" &&
				row.type === type &&
				row.fileVersion === asset.fileVersion
			const preview =
				(visible && images[index]) || (await staticIcon("dots"))
			return { ...asset, preview }
		})
	)
}
