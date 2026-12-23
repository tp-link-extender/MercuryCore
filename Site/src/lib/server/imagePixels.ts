import sharp from "sharp"

// The pixel limit cannot bound the work an SVG asks for, as a few KB of filters can occupy a decoder thread for minutes. Only raster images are supported anyway.
sharp.block({ operation: ["VipsForeignLoadSvg"] })

const maxDecodedPixels = 16_777_216

interface ImageDimensions {
	height: number
	pageHeight?: number
	pages?: number
	width: number
}

/** Reject images whose decoded frames would exceed the memory budget. */
export function assertImagePixelLimit({
	width,
	height,
	pageHeight,
	pages = 1,
}: ImageDimensions): void {
	const frameHeight = pageHeight ?? height
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(frameHeight) ||
		!Number.isSafeInteger(pages) ||
		width < 1 ||
		frameHeight < 1 ||
		pages < 1 ||
		width > maxDecodedPixels / frameHeight / pages
	)
		throw new RangeError(
			`Image exceeds the ${maxDecodedPixels} decoded-pixel limit`
		)
}

/** Reads image metadata and rejects oversized images before a decoder allocates their pixels. */
export async function readSafeImageBuffer(
	input: File | ArrayBuffer
): Promise<ArrayBuffer> {
	const buffer =
		input instanceof ArrayBuffer ? input : await input.arrayBuffer()
	const metadata = await sharp(buffer).metadata()
	assertImagePixelLimit(metadata)
	return buffer
}
