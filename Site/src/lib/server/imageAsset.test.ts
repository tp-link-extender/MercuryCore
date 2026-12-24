import { describe, expect, spyOn, test } from "bun:test"
import sharp from "sharp"
import {
	clothingAsset,
	imageAsset,
	itemImages,
	thumbnail,
	tShirt,
} from "./imageAsset.ts"

const png = await sharp({
	create: {
		background: "red",
		channels: 3,
		height: 300,
		noise: { mean: 128, sigma: 50, type: "gaussian" },
		width: 300,
	},
})
	.png()
	.toBuffer()
const file = (bytes: BlobPart): File => new File([bytes], "image.png")
const prepare = Object.freeze({
	clothingAsset,
	imageAsset,
	thumbnail: async (image: File) => thumbnail(await image.arrayBuffer()),
	tShirt,
})

describe.each(Object.entries(prepare))("%s", (_, save) => {
	test("prepares a complete image", async () => {
		expect(await save(file(new Uint8Array(png)))).toBeFunction()
	})

	test.each([
		// Its header is intact, so only decoding it finds the problem
		["a truncated image", new Uint8Array(png.subarray(0, png.length / 2))],
		[
			"an SVG",
			'<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>',
		],
	])("refuses %s before anything is saved", async (_name, bytes) => {
		const log = spyOn(console, "error").mockImplementation(() => {})
		try {
			const result = await save(file(bytes)).catch(() => "refused")
			expect(result).toBe("refused")
		} finally {
			log.mockRestore()
		}
	})
})

test.each([
	[2, true],
	[11, false],
	[12, false],
	[13, true],
	[18, true],
])("prepares the images of an item of type %i", async (type, hasThumb) => {
	const images = await itemImages(
		type,
		file(new Uint8Array(png)),
		new Uint8Array(png).buffer
	)
	expect(images?.texture).toBeFunction()
	expect(images?.thumb !== undefined).toBe(hasThumb)
})

test("leaves types that are not made from an image alone", async () => {
	expect(
		await itemImages(8, file("model"), new ArrayBuffer())
	).toBeUndefined()
})
