import { Accessor, Document, WebIO } from "@gltf-transform/core"
import sharp from "sharp"

const maxSceneBytes = 12 * 1024 * 1024
const maxVertices = 100_000
const maxTriangles = 150_000

interface SceneFiles {
	[name: string]: { content: string }
}

function file(files: SceneFiles, name: string): Buffer {
	if (!Object.hasOwn(files, name) || typeof files[name].content !== "string")
		throw new Error("Missing RCC attachment")
	return Buffer.from(files[name].content, "base64")
}

interface Surface {
	colour?: [number, number, number, number]
	path?: string
}

// RCC may export plain coloured parts without a texture. Only resolve in-memory attachments.
function readMaterials(mtl: string): Map<string, Surface> {
	const surfaces = new Map<string, Surface>()
	let surface: Surface | undefined
	for (const line of mtl.split("\n")) {
		const [kind, ...values] = line.trim().split(/\s+/)
		if (kind === "newmtl") {
			surface = {}
			surfaces.set(values[0], surface)
		}
		if (!surface) continue
		if (kind === "map_Kd") {
			if (values.length !== 1 || !/^[\w.-]+\.png$/i.test(values[0]))
				throw new Error("Invalid RCC texture reference")
			surface.path = values[0]
		}
		if (kind !== "Kd" && kind !== "d") continue
		const channels = values.map(Number)
		if (
			channels.length !== (kind === "d" ? 1 : 3) ||
			channels.some(n => !(n >= 0 && n <= 1))
		)
			throw new Error("Invalid RCC colour")
		if (kind === "Kd") {
			// OBJ uses display RGB. glTF base colour factors are linear.
			const [r, g, b] = channels.map(n =>
				n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
			)
			surface.colour = [r, g, b, 1]
		} else if (surface.colour) surface.colour[3] = channels[0]
	}
	return surfaces
}

function geometry(obj: string) {
	const arrays = { v: [] as number[], vn: [] as number[], vt: [] as number[] }
	const groups = new Map<string, number[]>()
	let indices: number[] | undefined
	let count = 0
	for (const row of obj.split("\n")) {
		const [kind, ...parts] = row.trim().split(/\s+/)
		if (kind === "v" || kind === "vt" || kind === "vn") {
			const values = parts.map(Number)
			const width = kind === "vt" ? 2 : 3
			if (
				values.length !== width ||
				values.some(n => !Number.isFinite(n) || Math.abs(n) > 1e6) ||
				arrays[kind].length >= maxVertices * width
			)
				throw new Error("Invalid RCC vertex")
			if (kind === "vt") values[1] = 1 - values[1]
			arrays[kind].push(...values)
		}
		if (kind === "usemtl") {
			indices = groups.get(parts[0]) ?? []
			groups.set(parts[0], indices)
			if (groups.size > 16) throw new Error("Too many materials")
		}
		if (kind !== "f") continue
		if (!indices || parts.length !== 3 || ++count > maxTriangles)
			throw new Error("Invalid RCC triangle")
		for (const part of parts) {
			// RCC emits one shared index for positions, UVs, and normals.
			const [v, t, n] = part.split("/").map(Number)
			if (
				!Number.isInteger(v) ||
				v < 1 ||
				v !== t ||
				v !== n ||
				v > arrays.v.length / 3
			)
				throw new Error("Invalid RCC index")
			indices.push(v - 1)
		}
	}
	if (
		!count ||
		arrays.v.length !== arrays.vn.length ||
		arrays.v.length / 3 !== arrays.vt.length / 2
	)
		throw new Error("Incomplete RCC geometry")
	return { ...arrays, groups }
}

/** Pack each texture once, share indexed attributes, and batch faces by material. */
export async function avatarModel(scene: Uint8Array): Promise<Uint8Array> {
	if (scene.byteLength > maxSceneBytes)
		throw new Error("Avatar export too large")
	const { files }: { files: SceneFiles } = JSON.parse(
		new TextDecoder().decode(scene)
	)
	const surfaces = readMaterials(file(files, "scene.mtl").toString())
	const { v, vn, vt, groups } = geometry(file(files, "scene.obj").toString())
	const doc = new Document()
	const buffer = doc.createBuffer()
	const mesh = doc.createMesh()
	const positions = doc
		.createAccessor()
		.setBuffer(buffer)
		.setType(Accessor.Type.VEC3)
		.setArray(Float32Array.from(v))
	const normals = doc
		.createAccessor()
		.setBuffer(buffer)
		.setType(Accessor.Type.VEC3)
		.setArray(Float32Array.from(vn))
	const uv = doc
		.createAccessor()
		.setBuffer(buffer)
		.setType(Accessor.Type.VEC2)
		.setArray(Float32Array.from(vt))
	const textures = new Map<string, ReturnType<Document["createTexture"]>>()
	let pixels = 0
	async function textureFor(
		path: string
	): Promise<ReturnType<Document["createTexture"]>> {
		let texture = textures.get(path)
		if (!texture) {
			const image = sharp(file(files, path), {
				limitInputPixels: 4096 * 4096,
			})
			const meta = await image.metadata()
			pixels += meta.width * meta.height
			if (meta.format !== "png" || pixels > 8 * 1024 * 1024)
				throw new Error("Invalid RCC texture")
			texture = doc
				.createTexture()
				.setMimeType("image/png")
				.setImage(await image.png().toBuffer())
			textures.set(path, texture)
		}
		return texture
	}
	for (const [name, faces] of groups) {
		const surface = surfaces.get(name)
		if (!surface || (!surface.path && !surface.colour) || !faces.length)
			throw new Error("Incomplete RCC material")
		const material = doc
			.createMaterial()
			.setMetallicFactor(0)
			.setRoughnessFactor(0.78)
			.setAlphaMode(
				surface.colour && surface.colour[3] < 1 ? "BLEND" : "MASK"
			)
			.setDoubleSided(true)
		if (surface.colour) material.setBaseColorFactor(surface.colour)
		if (surface.path)
			material.setBaseColorTexture(await textureFor(surface.path))
		const Index = v.length / 3 > 65535 ? Uint32Array : Uint16Array
		const indices = doc
			.createAccessor()
			.setBuffer(buffer)
			.setType(Accessor.Type.SCALAR)
			.setArray(Index.from(faces))
		mesh.addPrimitive(
			doc
				.createPrimitive()
				.setAttribute("POSITION", positions)
				.setAttribute("NORMAL", normals)
				.setAttribute("TEXCOORD_0", uv)
				.setIndices(indices)
				.setMaterial(material)
		)
	}
	doc.createScene().addChild(doc.createNode().setMesh(mesh))
	return new WebIO().writeBinary(doc)
}
