import sharp from "sharp"
import { readSafeImageBuffer } from "./imagePixels.ts"

export async function prepareBanner(file: File): Promise<Uint8Array> {
	if (!file.size || file.size > 10e6)
		throw new RangeError("Invalid banner size")
	const image = sharp(await readSafeImageBuffer(file), { failOn: "warning" })
	const { format, pages, autoOrient } = await image.metadata()
	if (!["png", "jpeg", "webp"].includes(format) || (pages ?? 1) !== 1)
		throw new TypeError("Unsupported banner format")
	if (autoOrient.width < 1920 || autoOrient.height < 320)
		throw new RangeError("Banner is too small")
	return image
		.rotate()
		.resize(1920, 320, { fit: "cover" })
		.webp({ quality: 88 })
		.toBuffer()
}
