import { expect, test } from "bun:test"
import { validateModelUpload } from "#lib/server/modelUpload.ts"
import { issueDownload, takeDownload } from "./downloads.server.ts"
import { legacyModel } from "./legacyModel.server.ts"

const xml = (body: string): Uint8Array<ArrayBuffer> =>
	new TextEncoder().encode(
		`<roblox version="4"><Item class="Model">${body}</Item></roblox>`
	)
const flag = (value: boolean): string => `<bool name="Disabled">${value}</bool>`

test("2013 download grants expire and cannot be replayed", () => {
	const file = { data: xml(""), scripts: false }
	const key = issueDownload("user", file, 0) ?? ""
	expect(takeDownload(key, 1)?.data).toEqual(file.data)
	expect(takeDownload(key, 2)).toBeUndefined()
	expect(
		takeDownload(issueDownload("user", file, 0) ?? "", 45000)
	).toBeUndefined()
	const first = issueDownload("user", file) ?? ""
	const other = issueDownload("other", file) ?? ""
	issueDownload("user", file)
	issueDownload("user", file)
	expect(takeDownload(first)).toBeUndefined()
	expect(takeDownload(other)?.data).toEqual(file.data)
})

test("nested scripts default to disabled and only change with consent", () => {
	const source =
		'<ProtectedString name="Source"><![CDATA[print("🌲<Item/>")]]></ProtectedString>'
	const file = xml(
		`<Item class="Script"><Properties>${source}${flag(false)}</Properties><Item class="LocalScript"/></Item><Item class="Script"><Properties/></Item><Item class="Script"></Item>`
	)
	const off = legacyModel(file)
	expect(off.scripts).toBe(true)
	for (const enabled of [false, true]) {
		const { data } = enabled ? legacyModel(off.data, true) : off
		expect(validateModelUpload(data.buffer)).toBe(true)
		const text = new TextDecoder().decode(data)
		expect(text).toContain(source)
		expect(text.split(flag(!enabled))).toHaveLength(5)
		expect(text).not.toContain(flag(enabled))
	}
})

test("static models pass through and linked source is rejected", () => {
	const data = xml('<Item class="Part"/>')
	expect(legacyModel(data)).toEqual({ data, scripts: false })
	expect(() =>
		legacyModel(
			xml(
				'<Item class="Script"><Properties><Content name="LinkedSource"><url>external</url></Content></Properties></Item>'
			)
		)
	).toThrow()
})
