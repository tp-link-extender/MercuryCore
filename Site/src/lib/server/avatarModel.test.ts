import { expect, test } from "bun:test"
import { WebIO } from "@gltf-transform/core"
import sharp from "sharp"
import { avatarModel } from "./avatarModel"
import { buildLoadscript } from "./loadscript"

test("the bundled avatar script accepts the Orbiter render parameters", async () => {
	const template = await Bun.file(
		`${import.meta.dir}/renderAvatar.lua`
	).text()
	const script = buildLoadscript(template, {
		ASSET_ID: "tester",
		BASE_URL: "example.org",
		PING_URL: "http://127.0.0.1:64990/ping/test",
		RENDER_TYPE: "Avatar",
	})
	expect(script).toContain('Click("obj"')
	expect(script).toContain('camera.Name = "ThumbnailCamera"')
	expect(script).toContain('"tester"')
})

const triangle = `v 0 0 0
v 1 0 0
v 0 1 0
vt 0 0
vt 1 0
vt 0 1
vn 0 0 1
vn 0 0 1
vn 0 0 1
usemtl shirt
f 1/1/1 2/2/2 3/3/3`
const texture = await sharp({
	create: { background: "red", channels: 3, height: 2, width: 2 },
})
	.png()
	.toBuffer()
const part = (value: string | Buffer): { content: string } => ({
	content: Buffer.from(value).toString("base64"),
})
const scene = (obj = triangle, path = "shirt.png"): Buffer =>
	Buffer.from(
		JSON.stringify({
			files: {
				"scene.mtl": part(`newmtl shirt\nmap_Kd ${path}`),
				"scene.obj": part(obj),
				"shirt.png": part(texture),
			},
		})
	)

test("writes one indexed GLB with embedded texture and glTF UVs", async () => {
	const model = await new WebIO().readBinary(await avatarModel(scene()))
	const root = model.getRoot()
	expect(root.listTextures()).toHaveLength(1)
	expect(root.listTextures()[0].getImage()).toBeTruthy()
	const [primitive] = root.listMeshes()[0].listPrimitives()
	expect(primitive.getIndices()?.getCount()).toBe(3)
	expect(primitive.getAttribute("TEXCOORD_0")?.getElement(0, [0, 0])).toEqual(
		[0, 1]
	)
})
test("invalid mesh data and non-local texture references are refused", async () => {
	for (const invalid of [
		scene(triangle.replace("3/3/3", "4/4/4")),
		scene(triangle.replace("1 0 0", "NaN 0 0")),
		scene(triangle, "../shirt.png"),
		scene(triangle, "https://example.org/texture.png"),
	])
		await expect(avatarModel(invalid)).rejects.toThrow()
})

test("plain RCC parts use the exported colour without needing a texture", async () => {
	const bytes = Buffer.from(
		JSON.stringify({
			files: {
				"scene.mtl": part("newmtl shirt\nKd 0 1 0\nd 1"),
				"scene.obj": part(triangle),
			},
		})
	)
	const root = (
		await new WebIO().readBinary(await avatarModel(bytes))
	).getRoot()
	expect(root.listTextures()).toHaveLength(0)
	expect(root.listMaterials()[0].getBaseColorFactor()).toEqual([0, 1, 0, 1])
})
