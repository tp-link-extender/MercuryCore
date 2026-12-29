import { expect, test } from "bun:test"
import { InvalidStoreRequestError } from "./dataStore.ts"
import { profileXML, withLoadMarker } from "./playerProfile.ts"

const initial = withLoadMarker("<Table></Table>")
const entry = (type: string, value: string, key = "test"): string =>
	`<Entry><Key>${key}</Key><Value Type="${type}">${value}</Value></Entry>`
const wrap = (body: string): string =>
	initial.replace("</Table>", `${body}</Table>`)
const encode = (xml: string): Uint8Array => new TextEncoder().encode(xml)
const instance =
	'<roblox version="4"><External>null</External><External>nil</External><Item class="StringValue" referent="RBX0"><Properties><string name="Name">Value</string><string name="Value">test</string></Properties></Item></roblox>'

test("ordinary values and instances retain native XML exactly", () => {
	const xml = wrap(
		entry("number", "-23", "coins") +
			entry("boolean", "true", "flag") +
			entry("string", "!&lt;&amp;", "label") +
			entry("instance", instance)
	)
	expect(profileXML(encode(xml))).toBe(xml)
	expect(withLoadMarker(xml)).toBe(xml)
	expect(profileXML(encode(initial))).toBe("<Table></Table>")
})

test("failed loads, corrupt tables, executable instances and excessive input never become saves", () => {
	for (const xml of [
		"<Table></Table>",
		initial.replace("true", "false"),
		initial.replace("Table", "Other"),
		initial.slice(0, -1),
		wrap(entry("string", "a") + entry("number", "1")),
		wrap(entry("number", "NaN")),
		wrap(entry("boolean", "0")),
		wrap(entry("string", "&unknown;")),
		wrap(entry("instance", instance.replace("StringValue", "Script"))),
		wrap(entry("instance", instance.replace("StringValue", "LocalScript"))),
		wrap(
			entry("instance", instance.replace("StringValue", "ModuleScript"))
		),
		wrap(
			entry(
				"instance",
				instance.replace(
					"<Properties>",
					"<Properties><ProtectedString/>"
				)
			)
		),
		wrap(
			entry(
				"instance",
				instance.replace(
					"<Properties>",
					`<Properties>${"<a>".repeat(35)}${"</a>".repeat(35)}`
				)
			)
		),
		wrap(entry("instance", '<roblox version="4"/>')),
		`<!DOCTYPE Table>${initial}`,
		wrap(entry("string", "a".repeat(262144))),
	])
		expect(() => profileXML(encode(xml))).toThrow(InvalidStoreRequestError)
	expect(() => profileXML(new Uint8Array([255]))).toThrow(
		InvalidStoreRequestError
	)
})
