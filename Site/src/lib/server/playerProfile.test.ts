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

test("ordinary values survive saving and loading", () => {
	const xml = wrap(
		entry("number", "-23", "coins") +
			entry("boolean", "true", "flag") +
			entry("string", "!&lt;&amp;&#13;\n", "label")
	)
	expect(profileXML(encode(xml))).toBe(xml)
	expect(withLoadMarker(xml)).toBe(xml)
	expect(profileXML(encode(initial))).toBe("<Table></Table>")
})

test("mixed snapshots and previously stored profiles keep only scalar entries", () => {
	const before = entry("number", "47", "coins")
	const after = entry("string", "&lt;Item&gt; &amp; text", "note")
	for (const body of [
		instance,
		instance.replace("StringValue", "Script"),
		instance.replace("StringValue", "LocalScript"),
		instance.replace("StringValue", "ModuleScript"),
		instance.replace("<Properties>", "<Properties><ProtectedString/>"),
		entry("number", "999", "fake"),
	]) {
		const xml = wrap(before + entry("instance", body) + after)
		const expected = wrap(before + after)
		expect(profileXML(encode(xml))).toBe(expected)
		expect(withLoadMarker(xml)).toBe(expected)
	}
})

test("an instance alone takes no quota and loads as an empty ready profile", () => {
	const xml = wrap(entry("instance", instance))
	expect(profileXML(encode(xml))).toBe("<Table></Table>")
	expect(withLoadMarker(xml)).toBe(initial)
})

test("untrusted values cannot introduce instance markup into scalar XML", () => {
	const xml = wrap(entry("string", "&lt;/Value&gt;&lt;Item/&gt;", "a&amp;b"))
	expect(profileXML(encode(xml))).toBe(xml)
	expect(withLoadMarker(xml)).toBe(xml)
	for (const invalid of [
		wrap(entry("string", instance)),
		wrap(entry("Instance", instance)),
		wrap(entry("instance", instance) + entry("number", "7")),
		wrap(entry("instance", instance, "__MercuryProfileReady")),
		wrap(entry("string", "x").replace("<Key>", "<Key/><Key>")),
		wrap(entry("instance", "<Item>")),
	]) {
		expect(() => profileXML(encode(invalid))).toThrow(
			InvalidStoreRequestError
		)
		expect(() => withLoadMarker(invalid)).toThrow(InvalidStoreRequestError)
	}
})

test("failed loads, corrupt tables and excessive input never become saves", () => {
	for (const xml of [
		"<Table></Table>",
		initial.replace("true", "false"),
		initial.replace("Table", "Other"),
		initial.slice(0, -1),
		wrap(entry("string", "a") + entry("number", "1")),
		wrap(entry("number", "NaN")),
		wrap(entry("boolean", "0")),
		wrap(entry("string", "&unknown;")),
		wrap(
			entry(
				"instance",
				instance.replace(
					"<Properties>",
					`<Properties>${"<a>".repeat(35)}${"</a>".repeat(35)}`
				)
			)
		),
		`<!DOCTYPE Table>${initial}`,
		wrap(entry("string", "a".repeat(262144))),
	])
		expect(() => profileXML(encode(xml))).toThrow(InvalidStoreRequestError)
	expect(() => profileXML(new Uint8Array([255]))).toThrow(
		InvalidStoreRequestError
	)
})
