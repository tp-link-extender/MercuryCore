import { modelUploadMaxBytes } from "#lib/modelUpload.ts"
import { parseModelXml, validateModelUpload } from "#lib/server/modelUpload.ts"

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

// Matches each comment, CDATA section, processing instruction and tag of a well-formed document. Attribute values may contain ">".
const markup =
	/<(?:!--[\s\S]*?-->|!\[CDATA\[[\s\S]*?\]\]>|\?[\s\S]*?\?>|(?:"[^"]*"|'[^']*'|[^"'>])*>)/g

const isElement = (
	child: Bun.XML.Node["children"][number]
): child is Bun.XML.Node => typeof child !== "string" && "name" in child

const textContent = ({ children }: Bun.XML.Node): string =>
	children
		.map(child => {
			if (typeof child === "string") return child
			return isElement(child) ? textContent(child) : ""
		})
		.join("")

// Only an empty reference can be loaded without fetching additional code.
const emptyReference = ({ children }: Bun.XML.Node): boolean =>
	children.length === 0 ||
	(children.filter(isElement).length <= 1 &&
		children.every(child =>
			typeof child === "string"
				? !child.trim()
				: isElement(child) &&
					child.name === "null" &&
					child.children.length === 0
		))

function checkXmlContent(element: Bun.XML.Node, selection: boolean): void {
	const { name, attributes, children } = element
	if (attributes.name === "LinkedSource" && !emptyReference(element))
		invalid()
	if (
		selection &&
		(name === "Content" || contentProperties.has(attributes.name)) &&
		localFile.test(textContent(element))
	)
		invalid()
	for (const child of children)
		if (isElement(child)) checkXmlContent(child, selection)
}

function* elements(element: Bun.XML.Node): Generator<Bun.XML.Node, void> {
	yield element
	for (const child of element.children)
		if (isElement(child)) yield* elements(child)
}

const disabledFlag = '<bool name="Disabled">true</bool>'

// Splice properties by their source offsets so embedded Lua, CDATA and unrelated properties stay intact.
function disableXmlScripts(xml: string, root: Bun.XML.Node): string {
	const items: { script: boolean; properties: boolean }[] = []
	const parts: string[] = []
	// Opening tags appear in the source in the same order as elements in the tree, which has their attributes decoded.
	const tree = elements(root)
	let cursor = 0
	let skip: number | undefined
	const replace = (start: number, end: number, value: string): void => {
		parts.push(xml.slice(cursor, start), value)
		cursor = end
	}
	for (const { 0: tag, index: start } of xml.matchAll(markup)) {
		if (tag[1] === "!" || tag[1] === "?") continue
		const end = start + tag.length
		const selfClosing = tag.endsWith("/>")
		const item = items.at(-1)
		if (tag[1] !== "/") {
			const { name, attributes } = tree.next().value ?? invalid()
			if (skip !== undefined) invalid()
			if (name === "Item") {
				const script = runnable(attributes.class)
				items.push({ properties: selfClosing, script })
				if (script && selfClosing)
					replace(
						end - 2,
						end,
						`><Properties>${disabledFlag}</Properties></Item>`
					)
			} else if (name === "Properties" && item?.script) {
				if (item.properties) invalid()
				item.properties = true
				if (selfClosing)
					replace(end - 2, end, `>${disabledFlag}</Properties>`)
				else replace(end, end, disabledFlag)
			} else if (
				item?.script &&
				["Disabled", "Enabled"].includes(attributes.name)
			)
				skip = start
			if (!selfClosing) continue
		}
		if (skip !== undefined) {
			replace(skip, end, "")
			skip = undefined
		} else if (/^(?:<\/Item\s*>|<Item[\s/])/.test(tag)) {
			const closed = items.pop()
			if (closed?.script && !closed.properties)
				replace(
					start,
					end,
					`<Properties>${disabledFlag}</Properties></Item>`
				)
		}
	}
	parts.push(xml.slice(cursor))
	return parts.join("")
}

function xmlModel(
	data: Uint8Array<ArrayBuffer>,
	preserveScriptStates: boolean,
	selection: boolean
): Model {
	const xml = new TextDecoder().decode(data)
	const root = parseModelXml(xml)
	checkXmlContent(root, selection)
	const scripts = elements(root).some(
		({ name, attributes }) => name === "Item" && runnable(attributes.class)
	)
	if (!scripts) return { data, scripts }
	// Also run for models whose scripts stay enabled, so one that cannot be disabled is rejected either way.
	const disabled = disableXmlScripts(xml, root)
	if (preserveScriptStates) return { data, scripts }
	return { data: new TextEncoder().encode(disabled), scripts }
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
