import {
	meshUploadMaxBytes,
	meshUploadV1TriangleLimit,
	meshUploadV2TriangleLimit,
	meshUploadV2VertexLimit,
} from "#lib/meshUpload.ts"

interface Geometry {
	indices: Uint32Array
	positions: Float32Array
}

function nativeFloat(token: string): number {
	// The old client's parser accumulates the mantissa as a double and uses powf for exponents outside -22 to 22.
	if (token.length > 128) return Number.NaN
	const exponentIndex = token.search(/[eE]/)
	const mantissa =
		exponentIndex === -1 ? token : token.slice(0, exponentIndex)
	const exponent =
		exponentIndex === -1 ? 0 : Number(token.slice(exponentIndex + 1))
	const dot = mantissa.indexOf(".")
	const power = exponent - (dot === -1 ? 0 : mantissa.length - dot - 1)
	if (Math.abs(exponent) > 0x7fffffff || Math.abs(power) > 0x7fffffff)
		return Number.NaN
	if (Math.abs(power) <= 22) return Math.fround(Number(token))
	return Math.fround(
		Number(mantissa.replace(".", "")) * Math.fround(10 ** power)
	)
}

function readV1(data: string, scale: number): Geometry | undefined {
	const count = /^[ \t\r\n]*(\d+)/.exec(data)
	if (!count) return
	const faces = Number(count[1])
	// Every face requires at least 9 triples of the form [0,0,0].
	if (
		!Number.isInteger(faces) ||
		faces < 1 ||
		faces > meshUploadV1TriangleLimit ||
		faces * 63 > data.length - count[0].length
	)
		return

	const positions = new Float32Array(faces * 9)
	const indices = new Uint32Array(faces * 3)
	// The native parser accepts whitespace before numbers and brackets, but expects delimiters immediately after numbers.
	const number = String.raw`[ \t\r\n]*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)`
	const triple = new RegExp(
		`[ \\t\\r\\n]*\\[${number},${number},${number}\\]`,
		"y"
	)
	triple.lastIndex = count[0].length

	for (const i of indices.keys()) {
		indices[i] = i
		for (let group = 0; group < 3; group++) {
			const values = triple.exec(data)
			if (!values) return
			for (let j = 0; j < 3; j++) {
				const value = nativeFloat(values[j + 1])
				if (!Number.isFinite(value)) return
				if (group === 0) positions[i * 3 + j] = value * scale
			}
		}
	}
	const trailing = /[ \t\r\n]*$/y
	trailing.lastIndex = triple.lastIndex
	if (!trailing.test(data)) return
	return { indices, positions }
}

function readV2(view: DataView, start: number): Geometry | undefined {
	const headerSize = 12
	const vertexStride = 36
	const faceStride = 12
	let offset = start
	if (view.byteLength < offset + headerSize) return
	if (
		view.getUint16(offset, true) !== headerSize ||
		view.getUint8(offset + 2) !== vertexStride ||
		view.getUint8(offset + 3) !== faceStride
	)
		return

	const vertices = view.getUint32(offset + 4, true)
	const faces = view.getUint32(offset + 8, true)
	offset += headerSize
	if (
		!vertices ||
		vertices > meshUploadV2VertexLimit ||
		!faces ||
		faces > meshUploadV2TriangleLimit ||
		offset + vertices * vertexStride + faces * faceStride !==
			view.byteLength
	)
		return

	const positions = new Float32Array(vertices * 3)
	const indices = new Uint32Array(faces * 3)
	for (let i = 0; i < vertices; i++)
		for (let j = 0; j < 9; j++) {
			const value = view.getFloat32(offset, true)
			if (!Number.isFinite(value)) return
			if (j < 3) positions[i * 3 + j] = value
			offset += 4
		}

	for (const i of indices.keys()) {
		const index = view.getUint32(offset, true)
		if (index >= vertices) return
		indices[i] = index
		offset += 4
	}
	return { indices, positions }
}

function readGeometry(buffer: ArrayBuffer): Geometry | undefined {
	if (buffer.byteLength < 13 || buffer.byteLength > meshUploadMaxBytes) return
	const bytes = new Uint8Array(buffer)
	const version = String.fromCodePoint(...bytes.subarray(0, 12))
	const offset = bytes[12] === 13 ? 14 : 13
	if (bytes[offset - 1] !== 10) return
	if (version === "version 2.00") return readV2(new DataView(buffer), offset)
	if (version === "version 1.00" || version === "version 1.01")
		return readV1(
			new TextDecoder("utf-8", { ignoreBOM: true }).decode(
				bytes.subarray(offset)
			),
			version === "version 1.00" ? 0.5 : 1
		)
}

// Reject a mesh whose triangles all have zero surface area.
function hasSurface({ indices, positions }: Geometry): boolean {
	for (let i = 0; i < indices.length; i += 3) {
		const a = indices[i] * 3
		const b = indices[i + 1] * 3
		const c = indices[i + 2] * 3
		const ux = positions[b] - positions[a]
		const uy = positions[b + 1] - positions[a + 1]
		const uz = positions[b + 2] - positions[a + 2]
		const vx = positions[c] - positions[a]
		const vy = positions[c + 1] - positions[a + 1]
		const vz = positions[c + 2] - positions[a + 2]
		if (uy * vz === uz * vy && uz * vx === ux * vz && ux * vy === uy * vx)
			continue
		return true
	}
	return false
}

/** Validates the native Roblox mesh without modifying the uploaded bytes. */
export function validateMeshUpload(buffer: ArrayBuffer): boolean {
	const mesh = readGeometry(buffer)
	if (!mesh) return false
	return hasSurface(mesh)
}
