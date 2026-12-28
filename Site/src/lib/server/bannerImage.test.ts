import { expect, test } from "bun:test"
import sharp from "sharp"
import { prepareBanner } from "./bannerImage.ts"

test("a submitted banner becomes a single wide WebP without metadata", async () => {
	const image = await sharp({
		create: {
			background: "#472294",
			channels: 3,
			height: 480,
			width: 2048,
		},
	})
		.withMetadata()
		.png()
		.toBuffer()
	const banner = await prepareBanner(new File([image], "cover.png"))
	const metadata = await sharp(banner).metadata()
	expect(metadata).toMatchObject({ format: "webp", height: 320, width: 1920 })
	expect(metadata.exif).toBeUndefined()
})

test("the minimum banner dimensions apply after rotation", async () => {
	for (const [width, height, orientation, valid] of [
		[1920, 320, 1, true],
		[1919, 320, 1, false],
		[1920, 319, 1, false],
		[320, 1920, 6, true],
		[1920, 320, 6, false],
	] as const) {
		const image = await sharp({
			create: { background: "red", channels: 3, height, width },
		})
			.withMetadata({ orientation })
			.jpeg()
			.toBuffer()
		const result = prepareBanner(new File([image], "cover.jpeg"))
		if (valid) await expect(result).resolves.toBeInstanceOf(Uint8Array)
		else await expect(result).rejects.toThrow("Banner is too small")
	}
})

test("invalid, oversized, and unsupported banners are rejected", async () => {
	for (const content of [
		"",
		"invalid",
		new Uint8Array(10_000_001),
		await sharp({
			create: { background: "red", channels: 3, height: 10, width: 10 },
		})
			.gif()
			.toBuffer(),
	])
		await expect(
			prepareBanner(new File([content], "cover.png"))
		).rejects.toThrow()
})
