import { SaxesParser } from "saxes"
import { modelUploadMaxBytes } from "#lib/modelUpload.ts"
import { validateModelUpload } from "#lib/server/modelUpload.ts"

interface Model {
	data: Uint8Array<ArrayBuffer>
	scripts: boolean
}
const runnable = (name: string): boolean =>
	name === "Script" || name === "LocalScript"

function invalid(): never {
	throw new Error("Unsupported model script properties")
}

// Binary models serialise Content properties as strings, just like names and Lua source.
const contentProperties = new Set([
	"AnimationId",
	"CursorIcon",
	"Graphic",
	"HoverImage",
	"Image",
	"MeshId",
	"MeshID",
	"MoonTextureId",
	"PantsTemplate",
	"PressedImage",
	"ShirtTemplate",
	"SkyboxBk",
	"SkyboxDn",
	"SkyboxFt",
	"SkyboxLf",
	"SkyboxRt",
	"SkyboxUp",
	"SoundId",
	"SunTextureId",
	"Texture",
	"TextureId",
	"TextureID",
	"Video",
])
const localFile = /^\s*(?:file:|[a-z]:[\\/]|\\\\)/i

function checkContent(chunk: Buffer, offset: number, count: number): void {
	if (chunk[offset] !== 1) invalid()
	let pos = offset + 1
	for (let i = 0; i < count; i++) {
		const size = chunk.readUInt32LE(pos)
		pos += 4
		if (
			pos + size > chunk.length ||
			localFile.test(chunk.toString("utf8", pos, pos + size))
		)
			invalid()
		pos += size
	}
	if (pos !== chunk.length) invalid()
}

// Splice properties by parser offsets so embedded Lua, CDATA and unrelated properties stay intact.
function xmlModel(
	data: Uint8Array<ArrayBuffer>,
	preserveScriptStates: boolean,
	selection: boolean
): Model {
	const xml = new TextDecoder().decode(data)
	const parser = new SaxesParser()
	const items: { script: boolean; properties: boolean }[] = []
	const parts: string[] = []
	let cursor = 0
	let scripts = false
	let skip = 0
	let contentDepth = 0
	let content = ""
	const append = (text: string): void => {
		if (contentDepth) content += text
	}
	parser.on("text", append)
	parser.on("cdata", append)
	const flag = '<bool name="Disabled">true</bool>'
	const replace = (start: number, value: string): void => {
		parts.push(xml.slice(cursor, start), value)
		cursor = parser.position
	}
	parser.on("opentag", tag => {
		if (
			selection &&
			(tag.name === "Content" ||
				contentProperties.has(tag.attributes.name))
		) {
			if (contentDepth) invalid()
			contentDepth = 1
			content = ""
		} else if (contentDepth) contentDepth++
		const item = items.at(-1)
		if (skip) invalid()
		if (tag.name === "Item") {
			const script = runnable(tag.attributes.class)
			scripts ||= script
			items.push({ properties: tag.isSelfClosing, script })
			if (script && tag.isSelfClosing)
				replace(
					xml.lastIndexOf("/", parser.position - 1),
					`><Properties>${flag}</Properties></Item>`
				)
		} else if (tag.name === "Properties" && item?.script) {
			if (item.properties) invalid()
			item.properties = true
			if (tag.isSelfClosing)
				replace(
					xml.lastIndexOf("/", parser.position - 1),
					`>${flag}</Properties>`
				)
			else replace(parser.position, flag)
		} else if (tag.attributes.name === "LinkedSource") {
			// Only an empty reference can be loaded without fetching additional code.
			const start = xml.lastIndexOf("<", parser.position - 1)
			if (
				!tag.isSelfClosing &&
				!/^\s*(?:<null\s*\/>\s*)?<\//.test(xml.slice(parser.position))
			)
				invalid()
			if (start < cursor) invalid()
		} else if (
			item?.script &&
			["Disabled", "Enabled"].includes(tag.attributes.name)
		)
			skip = xml.lastIndexOf("<", parser.position - 1)
	})
	parser.on("closetag", tag => {
		if (contentDepth) {
			contentDepth--
			if (!contentDepth && localFile.test(content)) invalid()
		}
		if (skip) {
			replace(skip, "")
			skip = 0
		}
		if (tag.name === "Item") {
			const item = items.pop()
			if (item?.script && !item.properties)
				replace(
					xml.lastIndexOf("<", parser.position - 1),
					`<Properties>${flag}</Properties></Item>`
				)
		}
	})
	parser.write(xml).close()
	if (!scripts || preserveScriptStates) return { data, scripts }
	parts.push(xml.slice(cursor))
	return { data: new TextEncoder().encode(parts.join("")), scripts }
}

function disabledChunk(id: number, count: number): Buffer {
	const chunk = Buffer.alloc(33 + count)
	chunk.write("PROP")
	chunk.writeUInt32LE(chunk.length - 16, 8)
	chunk.writeUInt32LE(id, 16)
	chunk.writeUInt32LE(8, 20)
	chunk.write("Disabled", 24)
	chunk[32] = 2 // Boolean vector
	chunk.fill(1, 33)
	return chunk
}

function processModel(
	data: Uint8Array<ArrayBuffer>,
	preserveScriptStates: boolean,
	selection: boolean
): Model {
	const counts = new Map<number, number>()
	const scripts = new Set<number>()
	const parts: Uint8Array[] = []
	let cursor = 0
	const valid = validateModelUpload(
		data.buffer,
		(kind, chunk, start, end) => {
			if (kind === "PRNT" && scripts.size > 0) {
				parts.push(data.subarray(cursor, start))
				for (const id of scripts)
					parts.push(disabledChunk(id, counts.get(id) ?? invalid()))
				cursor = start
			}
			if (kind !== "INST" && kind !== "PROP") return
			const id = chunk.readUInt32LE(0)
			const offset = 8 + chunk.readUInt32LE(4)
			const name = chunk.toString("utf8", 8, offset)
			if (name.includes("\0")) invalid()
			if (kind === "INST") {
				counts.set(id, chunk.readUInt32LE(offset + 1))
				if (runnable(name)) scripts.add(id)
			} else if (name === "LinkedSource") {
				const values = chunk.subarray(offset + 1)
				if (
					chunk[offset] !== 1 ||
					values.length !== 4 * (counts.get(id) ?? invalid()) ||
					values.some(Boolean)
				)
					invalid()
			} else if (selection && contentProperties.has(name))
				checkContent(chunk, offset, counts.get(id) ?? invalid())
			else if (
				scripts.has(id) &&
				(name === "Disabled" || name === "Enabled")
			) {
				parts.push(data.subarray(cursor, start))
				cursor = end
			}
		}
	)
	if (!valid) invalid()
	if (data[7] !== 0x21) {
		const result = xmlModel(data, preserveScriptStates, selection)
		if (result.data.byteLength > modelUploadMaxBytes) invalid()
		return result
	}
	if (scripts.size === 0) return { data, scripts: false }
	if (preserveScriptStates) return { data, scripts: true }
	parts.push(data.subarray(cursor))
	const result = Buffer.concat(parts)
	if (result.byteLength > modelUploadMaxBytes) invalid()
	return { data: Uint8Array.from(result), scripts: true }
}

export const legacyModel = (
	data: Uint8Array<ArrayBuffer>,
	preserveScriptStates = false
): Model => processModel(data, preserveScriptStates, false)

export function validSelection(
	bytes: ArrayBuffer,
	version: "2013" | "2016" = "2016"
): boolean {
	const data = new Uint8Array(bytes)
	if (version === "2016" && data[7] !== 0x21) return false
	try {
		// Check that the 2013 Toolbox can also insert the model with scripts disabled.
		processModel(data, version === "2016", true)
		return true
	} catch {
		return false
	}
}
