import { modelUploadMaxBytes } from "#lib/modelUpload.ts"
import { isPlaceFileHeader } from "./placeFile.ts"

const maxInstances = 1_000_000
const maxChunks = 100_000
const maxExpandedBytes = 100_000_000
const maxXmlDepth = 256

// Service instances are identifiable by their binary class format, but XML does not encode that flag.
const serviceClasses = new Set([
	"DataModel",
	"Workspace",
	"Terrain",
	"Players",
	"Lighting",
	"ReplicatedFirst",
	"ReplicatedStorage",
	"ServerStorage",
	"StarterGui",
	"StarterPack",
	"StarterPlayer",
	"Teams",
	"Chat",
	"Debris",
	"CoreGui",
	"NetworkClient",
	"NetworkServer",
	"Selection",
	"Stats",
	"ServiceProvider",
])

const validClass = (name: string): boolean =>
	/^[A-Za-z][A-Za-z0-9_]*$/.test(name) &&
	!name.endsWith("Service") &&
	!serviceClasses.has(name)

interface XmlAttributes {
	[_: string]: string | undefined
}

function invalid(): never {
	throw new Error("Invalid model structure")
}

const structuralElements = new Set([
	"roblox",
	"Item",
	"Properties",
	"SharedStrings",
])

/** Parse the root element of an XML model. The header check rejects anything between the XML declaration and the root, so a document type cannot declare entities here. */
export const parseModelXml = (xml: string): Bun.XML.Node =>
	Bun.XML.parse(xml, { compact: false })

function validXml(bytes: Uint8Array): boolean {
	const referentIds = new Set<string>()
	let instances = 0

	function checkItem({ class: className, referent }: XmlAttributes): void {
		if (!validClass(className ?? "")) invalid()
		if (++instances > maxInstances) invalid()
		if (!referent) return
		if (referentIds.has(referent)) invalid()
		referentIds.add(referent)
	}
	function checkPlacement(
		{ name, attributes }: Bun.XML.Node,
		parent?: string
	): void {
		if (!parent) {
			if (name !== "roblox" || attributes.version !== "4") invalid()
		} else if (name === "roblox") invalid()
		else if (name === "Item") {
			if (parent !== "roblox" && parent !== "Item") invalid()
			checkItem(attributes)
		} else if (parent === "roblox") {
			if (!["External", "Meta", "SharedStrings"].includes(name)) invalid()
		} else if (parent === "Item") {
			if (name !== "Properties") invalid()
		} else if (parent === "Properties") {
			if (!attributes.name) invalid()
		} else if (parent === "SharedStrings") {
			if (name !== "SharedString") invalid()
		} else if (["External", "Meta", "SharedString"].includes(parent))
			invalid()
	}
	function check(
		element: Bun.XML.Node,
		depth: number,
		parent?: string
	): void {
		const { name, attributes, children } = element
		// Roblox models do not put elements in a namespace.
		if (depth >= maxXmlDepth || name.includes(":") || attributes.xmlns)
			invalid()
		checkPlacement(element, parent)
		for (const child of children)
			if (typeof child === "string") {
				if (structuralElements.has(name) && child.trim()) invalid()
			} else if ("name" in child) check(child, depth + 1, name)
	}

	check(
		parseModelXml(new TextDecoder("utf-8", { fatal: true }).decode(bytes)),
		0
	)
	return instances > 0
}

// Roblox's binary format compresses individual chunks using raw LZ4 blocks.
function decompressBlock(data: Buffer, size: number): Buffer {
	const output = Buffer.alloc(size)
	let inputOffset = 0
	let outputOffset = 0
	function length(initial: number): number {
		let result = initial
		if (initial !== 15) return result
		let extra = 255
		while (extra === 255) {
			if (inputOffset === data.length) invalid()
			extra = data[inputOffset++]
			result += extra
		}
		return result
	}
	while (inputOffset < data.length) {
		const token = data[inputOffset++]
		const literals = length(token >> 4)
		if (
			inputOffset + literals > data.length ||
			outputOffset + literals > size
		)
			invalid()
		data.copy(output, outputOffset, inputOffset, inputOffset + literals)
		inputOffset += literals
		outputOffset += literals
		if (inputOffset === data.length) {
			if (outputOffset !== size) invalid()
			return output
		}
		const distance = data.readUInt16LE(inputOffset)
		inputOffset += 2
		const match = length(token & 15) + 4
		if (!distance || distance > outputOffset || outputOffset + match > size)
			invalid()
		for (let i = 0; i < match; i++)
			output[outputOffset + i] = output[outputOffset + i - distance]
		outputOffset += match
	}
	return invalid()
}

function readName(chunk: Buffer): string {
	const size = chunk.readUInt32LE(4)
	if (size === 0 || size > chunk.length - 8) invalid()
	return new TextDecoder("utf-8", { fatal: true }).decode(
		chunk.subarray(8, 8 + size)
	)
}

// Reference vectors store zigzag-encoded deltas with their bytes interleaved by significance.
function* referents(
	chunk: Buffer,
	offset: number,
	count: number
): Generator<number, void> {
	let id = 0
	for (let i = 0; i < count; i++) {
		const pos = offset + i
		const encoded =
			(chunk[pos] << 24) |
			(chunk[pos + count] << 16) |
			(chunk[pos + count * 2] << 8) |
			chunk[pos + count * 3]
		id += (encoded >>> 1) ^ -(encoded & 1)
		yield id
	}
}

function validParents(chunk: Buffer, count: number): boolean {
	if (
		chunk.length !== 5 + count * 8 ||
		chunk[0] !== 0 ||
		chunk.readUInt32LE(1) !== count
	)
		return false
	const parents = new Int32Array(count).fill(-2)
	const parentIds = referents(chunk, 5 + count * 4, count)
	for (const id of referents(chunk, 5, count)) {
		const parent = parentIds.next().value
		if (
			id < 0 ||
			id >= count ||
			parents[id] !== -2 ||
			typeof parent !== "number" ||
			parent < -1 ||
			parent >= count
		)
			return false
		parents[id] = parent
	}

	// Every parent chain must reach a root. Mark traversals to detect cycles in linear time.
	const states = new Uint8Array(count)
	for (let i = 0; i < count; i++) {
		let id = i
		while (id !== -1 && states[id] === 0) {
			states[id] = 1
			id = parents[id]
		}
		if (id !== -1 && states[id] === 1) return false
		id = i
		while (id !== -1 && states[id] === 1) {
			states[id] = 2
			id = parents[id]
		}
	}
	return true
}

type ChunkVisitor = (
	kind: string,
	chunk: Buffer,
	start: number,
	end: number
) => void

function validBinary(file: Buffer, visit?: ChunkVisitor): boolean {
	const classCount = file.readUInt32LE(16)
	const instanceCount = file.readUInt32LE(20)
	if (instanceCount === 0 || instanceCount > maxInstances) return false

	const classes = new Map<number, Set<string>>()
	const classNames = new Set<string>()
	const instances = new Uint8Array(instanceCount)
	let declared = 0
	let parentTable = false
	let offset = 32
	let expandedBytes = 0
	let chunks = 0
	while (offset < file.length) {
		if (++chunks > maxChunks || offset + 16 > file.length) return false
		const kind = file.toString("latin1", offset, offset + 4)
		const compressedSize = file.readUInt32LE(offset + 4)
		const size = file.readUInt32LE(offset + 8)
		if (file.readUInt32LE(offset + 12) !== 0) return false
		const start = offset + 16
		offset = start + (compressedSize || size)
		expandedBytes += size
		if (offset > file.length || expandedBytes > maxExpandedBytes)
			return false
		let chunk = file.subarray(start, offset)
		if (kind === "END\0")
			return (
				parentTable &&
				offset === file.length &&
				!compressedSize &&
				chunk.equals(Buffer.from("</roblox>"))
			)
		if (parentTable || size === 0) return false
		if (compressedSize) chunk = decompressBlock(chunk, size)
		if (kind === "INST") {
			const classId = chunk.readUInt32LE(0)
			const name = readName(chunk)
			const formatOffset = 8 + chunk.readUInt32LE(4)
			const count = chunk.readUInt32LE(formatOffset + 1)
			const idsOffset = formatOffset + 5
			if (
				classId >= classCount ||
				classes.has(classId) ||
				!validClass(name) ||
				classNames.has(name) ||
				chunk[formatOffset] !== 0 ||
				count === 0 ||
				declared + count > instanceCount ||
				chunk.length !== idsOffset + count * 4
			)
				return false
			for (const id of referents(chunk, idsOffset, count)) {
				if (id < 0 || id >= instanceCount || instances[id]) return false
				instances[id] = 1
			}
			declared += count
			classes.set(classId, new Set())
			classNames.add(name)
		} else if (kind === "PROP") {
			const properties = classes.get(chunk.readUInt32LE(0))
			const name = readName(chunk)
			const typeOffset = 8 + chunk.readUInt32LE(4)
			if (
				!properties ||
				properties.has(name) ||
				typeOffset + 1 >= chunk.length ||
				chunk[typeOffset] === 0
			)
				return false
			properties.add(name)
		} else if (kind === "PRNT") {
			if (
				classes.size !== classCount ||
				declared !== instanceCount ||
				!validParents(chunk, instanceCount)
			)
				return false
			parentTable = true
		} else if (!["META", "SSTR"].includes(kind)) return false
		visit?.(kind, chunk, start - 16, offset)
	}
	return false
}

/** Check the structure of a complete Roblox binary or XML model, without loading its instances or running scripts. */
export function validateModelUpload(
	buffer: ArrayBuffer,
	visitBinary?: ChunkVisitor
): boolean {
	if (buffer.byteLength > modelUploadMaxBytes) return false
	const bytes = Buffer.from(buffer)
	if (!isPlaceFileHeader(bytes)) return false
	try {
		return bytes[7] === 0x21
			? validBinary(bytes, visitBinary)
			: validXml(bytes)
	} catch {
		return false
	}
}
