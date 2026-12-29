import { SaxesParser } from "saxes"
import { InvalidStoreRequestError } from "./dataStore.ts"

// Native LoadData also signals DataReady on transport failure. Only a successful
// response contains this reserved key. Keep it so clearing the last key still
// produces a non-empty native SaveData request.
const marker = "__MercuryProfileReady"
const initial =
	'<Table><Entry><Key>__MercuryProfileReady</Key><Value Type="boolean">true</Value></Entry></Table>'

function check(ok: unknown): asserts ok {
	if (!ok) throw new InvalidStoreRequestError()
}

// Validate the engine's web table without rebuilding the instance serialisation.
function validate(xml: string, saving = false): string {
	check(
		Buffer.byteLength(xml) <= 262144 &&
			!xml.includes("<!") &&
			!xml.includes("<?")
	)
	const parser = new SaxesParser()
	const stack: string[] = []
	const keys = new Set<string>()
	let key = ""
	let kind = ""
	let value = ""
	let instance = false
	let items = 0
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
			instance = false
			items = 0
		} else if (depth === 2) {
			if (name === "Key") check(!key && !kind)
			else {
				check(name === "Value" && key && !kind && !keys.has(key))
				keys.add(key)
				kind = tag.attributes.Type
				check(
					["boolean", "string", "number", "instance"].includes(kind)
				)
			}
		} else {
			check(kind === "instance" && stack[2] === "Value")
			if (depth === 3) {
				check(
					!instance &&
						name === "roblox" &&
						tag.attributes.version === "4"
				)
				instance = true
			}
			if (depth === 4) check(name === "External" || name === "Item")
			if (name === "Item") {
				check(stack[depth - 1] === "Item" || depth === 4)
				if (depth === 4) check(++items === 1)
				check(
					/^[A-Za-z][A-Za-z0-9]*$/.test(tag.attributes.class ?? "") &&
						!/script/i.test(tag.attributes.class)
				)
			}
			check(name !== "ProtectedString")
		}
		stack.push(name)
	})
	parser.on("text", text => {
		if (stack.length === 3 && stack[2] === "Key") key += text
		else if (stack.length === 3 && stack[2] === "Value") value += text
		else if (stack.length < 4) check(!text.trim())
	})
	parser.on("closetag", () => {
		if (stack.length === 2) {
			check(kind && key && key.length <= 1024)
			if (kind === "boolean") check(value === "true" || value === "false")
			if (kind === "number")
				check(value.trim() !== "" && Number.isFinite(Number(value)))
			if (kind === "instance")
				check(instance && items === 1 && !value.trim())
			if (key === marker) ready = kind === "boolean" && value === "true"
		}
		stack.pop()
	})
	try {
		parser.write(xml).close()
	} catch {
		throw new InvalidStoreRequestError()
	}
	check(ready)
	return saving && keys.size === 1 ? "<Table></Table>" : xml
}

export function profileXML(bytes: Uint8Array): string {
	try {
		return validate(
			new TextDecoder("utf-8", { fatal: true }).decode(bytes),
			true
		)
	} catch {
		throw new InvalidStoreRequestError()
	}
}

export const withLoadMarker = (xml: string): string =>
	validate(xml === "<Table></Table>" ? initial : xml)
