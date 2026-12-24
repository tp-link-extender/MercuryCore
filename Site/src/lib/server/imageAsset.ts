import sharp from "sharp"
import { readSafeImageBuffer } from "./imagePixels"

// Bun.Image only decodes when its output is read. Each function encodes before returning, so a broken image is refused before its asset is paid for and recorded.

/**
 * Creates an image asset based off a file object
 * @param file A File object for the image to save
 * @param sharpOptions Extra options to pass to sharp
 * @returns A function that saves the image to ../data/assets
 * @example
 * const save = await imageAsset(image)
 * const id = // Load from database
 * save(id)
 */
// Async by contract: callers await the returned save function
export async function imageAsset(file: File) {
	try {
		const bytes = await new Bun.Image(await readSafeImageBuffer(file))
			.resize(256, 256, { fit: "inside" })
			.png()
			.bytes()
		return (id: number) => Bun.write(`../data/assets/${id}`, bytes)
	} catch (err) {
		console.error(err)
		throw new Error("Image asset failed to upload", { cause: err })
	}
}

/**
 * Creates a clothing asset based off a file object
 * @param file A File object for the image to save
 * @param sharpOptions Extra options to pass to sharp
 * @returns A function that saves the image to ../data/assets
 * @example
 * const save = await clothingAsset(image)
 * const id = // Load from database
 * save(id)
 */
// Async by contract: callers await the returned save function
export async function clothingAsset(file: File) {
	try {
		const bytes = await new Bun.Image(await readSafeImageBuffer(file))
			.resize(585, 559, { fit: "fill" })
			.png()
			.bytes()
		return (id: number) => Bun.write(`../data/assets/${id}`, bytes)
	} catch (err) {
		console.error(err)
		throw new Error("Clothing asset failed to upload", { cause: err })
	}
}

/**
 * Creates an image thumbnail based off a file object
 * @param b An ArrayBuffer for the image to save
 * @param sharpOptions Extra options to pass to sharp
 * @returns A function that saves the image to data/assets
 * @example
 * const save = await thumbnail(image)
 * const id = // Load from database
 * save(id)
 */
// Async by contract: callers await the returned save function
export async function thumbnail(b: ArrayBuffer) {
	try {
		const bytes = await new Bun.Image(await readSafeImageBuffer(b))
			.resize(420, 420, { fit: "fill" })
			.webp()
			.bytes()
		return (id: number) => Bun.write(`../data/thumbnails/${id}`, bytes)
	} catch (err) {
		console.error(err)
		throw new Error("Thumbnail failed to upload", { cause: err })
	}
}

const tShirtOpts = Object.freeze({
	background: { alpha: 0, b: 0, g: 0, r: 0 },
	fit: "contain",
	position: "top",
})

/**
 * Creates an T-Shirt image asset based off a file object
 * @param file A File object for the image to save
 * @returns A function that saves the image to ../data/assets
 * @example
 * const save = await tShirt(image)
 * const id = // Load from database
 * save(id)
 */
export async function tShirt(file: File) {
	// The Buffer itself, not its .buffer: a Buffer can be a view into a larger ArrayBuffer, which would write bytes that aren't part of the image
	const buffer = await sharp(await readSafeImageBuffer(file))
		.resize(420, 420, tShirtOpts)
		.png()
		.toBuffer()
		.catch(() => {
			throw new Error("Image asset failed to upload")
		})

	return (id: number) => Bun.write(`../data/assets/${id}`, buffer)
}

/**
 * Creates a T-Shirt thumbnail based off a file object
 * @param b An ArrayBuffer for the image to save
 * @returns A function that saves the image to data/assets
 * @example
 * const save = await tShirtThumbnail(image)
 * const id = // Load from database
 * save(id)
 */
export async function tShirtThumbnail(b: ArrayBuffer) {
	const input = await sharp(await readSafeImageBuffer(b))
		.resize(250, 250, tShirtOpts)
		.toBuffer() // ok
	const buffer = await sharp("../Assets/tShirtTemplate.webp")
		.composite([{ input }])
		.avif()
		.toBuffer()
		.catch(() => {
			throw new Error("Thumbnail failed to upload")
		})

	return (id: number) => Bun.write(`../data/thumbnails/${id}`, buffer)
}

type SaveImage = (id: number) => Promise<number>

/**
 * Encodes an uploaded image as the texture and thumbnail of an item, without saving either.
 * @param type The type of the item: a T-Shirt, Shirt, Pants, Decal or Face.
 * @returns Functions that save the texture and the thumbnail, or undefined for other types. Shirts and pants have no thumbnail here, as theirs is rendered.
 */
export async function itemImages(
	type: number,
	file: File,
	bytes: ArrayBuffer
): Promise<{ texture: SaveImage; thumb?: SaveImage } | undefined> {
	switch (type) {
		case 2: {
			const [texture, thumb] = await Promise.all([
				tShirt(file),
				tShirtThumbnail(bytes),
			])
			return { texture, thumb }
		}
		case 11:
		case 12:
			return { texture: await clothingAsset(file) }
		case 13:
		case 18: {
			const [texture, thumb] = await Promise.all([
				imageAsset(file),
				thumbnail(bytes),
			])
			return { texture, thumb }
		}
	}
}
