import { expect, test } from "bun:test"
import { rejects } from "node:assert/strict"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, relative } from "node:path"
import sharp from "sharp"
import { typeToNumber } from "../assetTypes.ts"
import { renderTypeOf } from "../renderTypes.ts"
import { assetThumbnailCurrent, saveAssetThumbnail } from "./assetThumbnail.ts"
import { buildLoadscript } from "./loadscript.ts"
import { modelRenderValues } from "./modelRender.ts"

test("publishes current 420 × 420 Orbiter thumbnails and rejects invalid images", async () => {
	const directory = await mkdtemp(join(tmpdir(), "mesh-thumbnail-"))
	try {
		const path = relative(
			process.cwd(),
			join(directory, `7-${"a".repeat(64)}`)
		)
		const isCurrent = (): Promise<boolean> => Promise.resolve(true)
		const image = await sharp({
			create: {
				background: "#f00",
				channels: 4,
				height: 420,
				width: 420,
			},
		})
			.png()
			.toBuffer()
		expect(await saveAssetThumbnail(path, image, isCurrent)).toBe(true)
		expect(new Uint8Array(await Bun.file(path).arrayBuffer())).toEqual(
			new Uint8Array(image)
		)
		expect(
			await saveAssetThumbnail(path, image, () => Promise.resolve(false))
		).toBe(false)
		const invalid = await saveAssetThumbnail(
			path,
			image.subarray(0, 64),
			isCurrent
		).catch((err: unknown) => err)
		expect(invalid).toBeInstanceOf(Error)
		expect(invalid).toMatchObject({ message: "Invalid asset thumbnail" })
		const wrongSize = await sharp(image).resize(150, 150).toBuffer()
		await rejects(
			saveAssetThumbnail(path, wrongSize, isCurrent),
			/Invalid asset thumbnail/
		)
		expect(new Uint8Array(await Bun.file(path).arrayBuffer())).toEqual(
			new Uint8Array(image)
		)
		expect(await readdir(directory)).toEqual([`7-${"a".repeat(64)}`])
	} finally {
		await rm(directory, { force: true, recursive: true })
	}
})

for (const item of ["Mesh", "Model", "Hat", "Gear"] as const) {
	const assetType = typeToNumber[item]
	const type = renderTypeOf(assetType)
	const template = Bun.file(
		type === "Mesh"
			? "../data/server/render/renderMesh.lua"
			: `${import.meta.dir}/renderModel.lua`
	)
	test.skipIf(type === "Mesh" && !(await template.exists()))(
		`compiled ${item} render disables scripts and uses the expected crop`,
		async () => {
			if (!type) throw new Error(`Missing renderer for ${item}`)
			const location = "https://example.org/asset?id=7&render=test"
			const script = buildLoadscript(await template.text(), {
				ASSET_ID: "7",
				BASE_URL: "example.org",
				PING_URL: "http://127.0.0.1:64990/ping/test",
				RENDER_TYPE: type,
				...(type === "Mesh"
					? { MESH_LOCATION: `${location}&downloadTicket=test` }
					: modelRenderValues(location, assetType)),
			})
			expect(script).toMatch(/ScriptsDisabled\s*=\s*true/)
			expect(script.replaceAll(/\s/g, "").replaceAll("'", '"')).toContain(
				`:Click("PNG",1024,1024,true,${item !== "Model"})`
			)
			if (type === "Mesh")
				expect(script).toContain(`${location}&downloadTicket=test`)
			else {
				expect(script.replaceAll(/\s/g, "")).toContain(
					`GetObjects("${location}")`
				)
				expect(script).toMatch(
					/ScriptsDisabled\s*=\s*true[\s\S]*GetObjects/
				)
			}
		}
	)
}

for (const type of [4, 10] as const)
	test(`render publication checks version, type, and visibility for type ${type}`, () => {
		const asset = { name: "Asset", type, visibility: "Visible" }
		const version = "a".repeat(64)
		expect(assetThumbnailCurrent(asset, type)).toBe(true)
		expect(assetThumbnailCurrent(asset, type, null)).toBe(true)
		expect(
			assetThumbnailCurrent({ ...asset, fileVersion: null }, type)
		).toBe(true)
		expect(
			assetThumbnailCurrent({ ...asset, fileVersion: version }, type)
		).toBe(false)
		expect(
			assetThumbnailCurrent(
				{ ...asset, fileVersion: version },
				type,
				version
			)
		).toBe(true)
		expect(
			assetThumbnailCurrent(
				{ ...asset, fileVersion: version },
				type,
				"stale"
			)
		).toBe(false)
		expect(
			assetThumbnailCurrent({ ...asset, visibility: "Pending" }, type)
		).toBe(type === 4)
		expect(
			assetThumbnailCurrent({ ...asset, visibility: "Moderated" }, type)
		).toBe(false)
		expect(assetThumbnailCurrent({ ...asset, type: 5 }, type)).toBe(false)
		expect(assetThumbnailCurrent(undefined, type)).toBe(false)
	})
