import { expect, test } from "bun:test"
import { meshUploadMaxBytes } from "#lib/meshUpload.ts"
import { validateMeshUpload } from "./meshUpload.ts"

const textFace =
	"[0,0,0][0,0,1][0,0,0][1.0e+0,0,0][0,0,1][1,0,0][0,1,0][0,0,1][0,1,0]"
const textMesh = (version = "1.01", faces = 1): string =>
	`version ${version}\r\n${faces}\r\n${textFace}\r\n`

const bytes = (text: string): ArrayBuffer =>
	new TextEncoder().encode(text).buffer

function binaryMesh(): ArrayBuffer {
	const header = new TextEncoder().encode("version 2.00\n")
	const buffer = new ArrayBuffer(145)
	new Uint8Array(buffer).set(header)
	const view = new DataView(buffer)
	view.setUint16(13, 12, true)
	view.setUint8(15, 36)
	view.setUint8(16, 12)
	view.setUint32(17, 3, true)
	view.setUint32(21, 1, true)
	view.setFloat32(61, 1, true)
	view.setFloat32(101, 1, true)
	view.setUint32(137, 1, true)
	view.setUint32(141, 2, true)
	return buffer
}

test("accepts complete native text and binary meshes", () => {
	expect(validateMeshUpload(bytes(textMesh("1.00")))).toBe(true)
	expect(validateMeshUpload(bytes(textMesh("1.01")))).toBe(true)
	expect(validateMeshUpload(binaryMesh())).toBe(true)
})

test("rejects malformed, degenerate and unsupported text meshes", () => {
	for (const mesh of [
		"version 1.01\n",
		textMesh("1.01x"),
		textMesh("3.00"),
		textMesh("1.01", 2),
		textMesh("1.01", 0),
		textMesh("1.01", 200_001),
		textMesh().slice(0, -3),
		`${textMesh()} extra`,
		`${textMesh()}\u0000`,
		textMesh().replace("1.0e+0", "NaN"),
		textMesh().replace("1.0e+0", "1e300"),
		textMesh().replace("1.0e+0", "0e300"),
		textMesh().replace("1.0e+0", "1e"),
		textMesh().replace("1.0e+0", "0x1"),
		textMesh()
			.replace("[1.0e+0,0,0]", "[0,0,0]")
			.replace("[0,1,0]", "[0,0,0]"),
	])
		expect(validateMeshUpload(bytes(mesh))).toBe(false)
})

test("rejects malformed, non-finite and out-of-range binary meshes", () => {
	const mesh = binaryMesh()
	expect(validateMeshUpload(mesh.slice(0, -1))).toBe(false)
	const extra = new Uint8Array(mesh.byteLength + 1)
	extra.set(new Uint8Array(mesh))
	expect(validateMeshUpload(extra.buffer)).toBe(false)

	const view = new DataView(mesh)
	view.setUint8(15, 40)
	expect(validateMeshUpload(mesh)).toBe(false)
	view.setUint8(15, 36)
	view.setUint8(16, 16)
	expect(validateMeshUpload(mesh)).toBe(false)
	view.setUint8(16, 12)
	view.setUint32(17, 0xffffffff, true)
	expect(validateMeshUpload(mesh)).toBe(false)
	view.setUint32(17, 3, true)
	view.setFloat32(57, Number.NaN, true)
	expect(validateMeshUpload(mesh)).toBe(false)
	view.setFloat32(57, 0, true)
	view.setUint32(141, 3, true)
	expect(validateMeshUpload(mesh)).toBe(false)
	view.setUint32(141, 2, true)
	view.setFloat32(61, 0, true)
	expect(validateMeshUpload(mesh)).toBe(false)
})

test("rejects input over the mesh upload limit", () => {
	expect(validateMeshUpload(new ArrayBuffer(meshUploadMaxBytes + 1))).toBe(
		false
	)
})

test("enforces the client's 16-bit batch vertex limit", () => {
	const text = (faces: number): ArrayBuffer =>
		bytes(`version 1.01\n${faces}\n${textFace.repeat(faces)}`)
	expect(validateMeshUpload(text(10_922))).toBe(true)
	expect(validateMeshUpload(text(10_923))).toBe(false)

	const binary = (vertices: number): ArrayBuffer => {
		const original = binaryMesh()
		const buffer = new Uint8Array(25 + vertices * 36 + 12)
		buffer.set(new Uint8Array(original, 0, 25 + 3 * 36))
		buffer.set(new Uint8Array(original, 25 + 3 * 36), 25 + vertices * 36)
		new DataView(buffer.buffer).setUint32(17, vertices, true)
		return buffer.buffer
	}
	expect(validateMeshUpload(binary(32_768))).toBe(true)
	expect(validateMeshUpload(binary(32_769))).toBe(false)
})

test("enforces the V2 face limit", () => {
	const original = binaryMesh()
	const binary = (faces: number): ArrayBuffer => {
		const buffer = new Uint8Array(25 + 3 * 36 + faces * 12)
		buffer.set(new Uint8Array(original))
		new DataView(buffer.buffer).setUint32(21, faces, true)
		return buffer.buffer
	}
	expect(validateMeshUpload(binary(200_000))).toBe(true)
	expect(validateMeshUpload(binary(200_001))).toBe(false)
})
