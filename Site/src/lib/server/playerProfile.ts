import { SaxesParser } from "saxes"
import { InvalidStoreRequestError } from "./dataStore.ts"
import { escapeXml } from "./xmlTemplate.ts"

// Native LoadData also signals DataReady on transport failure. Only a successful
// response contains this reserved key. Keep it so clearing the last key still
// produces a non-empty native SaveData request.
const marker = "__MercuryProfileReady"
const initial =
	'<Table><Entry><Key>__MercuryProfileReady</Key><Value Type="boolean">true</Value></Entry></Table>'

function check(ok: unknown): asserts ok {
	if (!ok) throw new InvalidStoreRequestError()
}

// XML readers normalize literal carriage returns to line feeds. Preserve a
// numeric character reference across repeated save and load cycles.
const text = (value: string): string =>
	escapeXml(value).replaceAll("\r", "&#13;")

// Rebuild the table on both paths. Even profiles saved by an older host must
// never send instance XML to the engine's object deserializer.
function scalarTable(xml: string, saving = false): string {
	check(
		Buffer.byteLength(xml) <= 262144 &&
			!xml.includes("<!") &&
			!xml.includes("<?")
	)
	const parser = new SaxesParser()
	const stack: string[] = []
	const keys = new Set<string>()
	const entries: string[] = []
	let key = ""
	let kind = ""
	let value = ""
	let hasKey = false
	let ready = false
	let nodes = 0
	parser.on("opentag", tag => {
		const depth = stack.length
		const name = tag.name
		check(depth < 32 && ++nodes <= 8192)
		if (depth < 3)
			check(
				Object.keys(tag.attributes).length ===
					(name === "Value" ? 1 : 0)
			)
		if (depth === 0) check(name === "Table")
		else if (depth === 1) {
			check(name === "Entry")
			key = ""
			kind = ""
			value = ""
			hasKey = false
		} else if (depth === 2) {
			if (name === "Key") {
				check(!hasKey && !kind)
				hasKey = true
			} else {
				check(name === "Value" && key && !kind && !keys.has(key))
				keys.add(key)
				kind = tag.attributes.Type
				check(
					["boolean", "string", "number", "instance"].includes(kind)
				)
			}
		} else check(kind === "instance" && stack[2] === "Value")
		stack.push(name)
	})
	parser.on("text", text => {
		if (stack.length === 3 && stack[2] === "Key") key += text
		else if (stack.length === 3 && stack[2] === "Value") {
			if (kind !== "instance") value += text
		} else if (stack.length < 4) check(!text.trim())
	})
	parser.on("closetag", () => {
		if (stack.length === 2) {
			check(kind && key && key.length <= 1024)
			if (kind === "boolean") check(value === "true" || value === "false")
			if (kind === "number")
				check(value.trim() !== "" && Number.isFinite(Number(value)))
			if (key === marker) ready = kind === "boolean" && value === "true"
			if (kind !== "instance")
				entries.push(
					`<Entry><Key>${text(key)}</Key><Value Type="${kind}">${text(value)}</Value></Entry>`
				)
		}
		stack.pop()
	})
	try {
		parser.write(xml).close()
	} catch {
		throw new InvalidStoreRequestError()
	}
	check(ready)
	if (saving && entries.length === 1) return "<Table></Table>"
	const table = `<Table>${entries.join("")}</Table>`
	check(Buffer.byteLength(table) <= 262144)
	return table
}

export function profileXML(bytes: Uint8Array): string {
	try {
		return scalarTable(
			new TextDecoder("utf-8", { fatal: true }).decode(bytes),
			true
		)
	} catch {
		throw new InvalidStoreRequestError()
	}
}

export const withLoadMarker = (xml: string): string =>
	scalarTable(xml === "<Table></Table>" ? initial : xml)
