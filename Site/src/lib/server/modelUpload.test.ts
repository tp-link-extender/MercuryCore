import { describe, expect, test } from "bun:test"
import {
	legacyModel,
	validSelection,
} from "../../routes/studio/toolbox/legacyModel.server.ts"
import { validateModelUpload } from "./modelUpload"

const xml = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer
const bytes = (buffer: Buffer): ArrayBuffer => Uint8Array.from(buffer).buffer

function u32(value: number): Buffer {
	const result = Buffer.alloc(4)
	result.writeUInt32LE(value)
	return result
}

const name = (text: string): Buffer =>
	Buffer.concat([u32(Buffer.byteLength(text)), Buffer.from(text)])

function references(...ids: number[]): Buffer {
	const data = Buffer.alloc(ids.length * 4)
	let previous = 0
	for (let i = 0; i < ids.length; i++) {
		const delta = ids[i] - previous
		previous = ids[i]
		const encoded = (delta << 1) ^ (delta >> 31)
		for (let byte = 0; byte < 4; byte++)
			data[i + byte * ids.length] = encoded >>> ((3 - byte) * 8)
	}
	return data
}

function chunk(kind: string, data: Buffer, compressed?: Buffer): Buffer {
	return Buffer.concat([
		Buffer.from(kind),
		u32(compressed?.length ?? 0),
		u32(data.length),
		u32(0),
		compressed ?? data,
	])
}

function instanceClass(className: string, id = 0, service = false): Buffer {
	return Buffer.concat([
		u32(id),
		name(className),
		Buffer.from([service ? 1 : 0]),
		u32(1),
		references(id),
		Buffer.from(service ? [1] : []),
	])
}

const end = chunk("END\0", Buffer.from("</roblox>"))

function model(...chunks: Buffer[]): Buffer {
	const header = Buffer.alloc(32)
	header.set(Buffer.from("<roblox!\u0089\u00FF\r\n\u001A\n", "latin1"))
	header.writeUInt32LE(1, 16)
	header.writeUInt32LE(1, 20)
	return Buffer.concat([header, ...chunks])
}

const parentTable = (parent = -1): Buffer =>
	chunk(
		"PRNT",
		Buffer.concat([
			Buffer.from([0]),
			u32(1),
			references(0),
			references(parent),
		])
	)

const literals = (data: Buffer): Buffer =>
	data.length < 15
		? Buffer.concat([Buffer.from([data.length << 4]), data])
		: Buffer.concat([Buffer.from([0xf0, data.length - 15]), data])

const part = instanceClass("Part")
const partModel = model(chunk("INST", part), parentTable(), end)

test("2016 selection uploads accept embedded scripts but reject linked code and local files", () => {
	const selection = (property: string, value: string): ArrayBuffer => {
		const prop = Buffer.concat([
			u32(0),
			name(property),
			Buffer.from([1]),
			name(value),
		])
		return bytes(
			model(
				chunk("INST", instanceClass("Script")),
				chunk("PROP", prop, literals(prop)),
				parentTable(),
				end
			)
		)
	}
	expect(validSelection(bytes(partModel))).toBe(true)
	expect(validSelection(selection("Source", "print('example')"))).toBe(true)
	expect(validSelection(selection("LinkedSource", ""))).toBe(true)
	expect(
		validSelection(selection("LinkedSource", "rbxassetid://123456789"))
	).toBe(false)
	for (const prop of [
		"Texture",
		"ShirtTemplate",
		"PantsTemplate",
		"Graphic",
		"SkyboxBk",
		"HoverImage",
	]) {
		for (const path of [
			"file:///local.png",
			String.raw`C:\local.png`,
			String.raw`\\pc\image.png`,
		])
			expect(validSelection(selection(prop, path))).toBe(false)
		expect(validSelection(selection(prop, "rbxassetid://123456789"))).toBe(
			true
		)
	}
	expect(validSelection(selection("Name", "file:///example"))).toBe(true)
	expect(validSelection(selection("MeshId", "rbxassetid://123456789"))).toBe(
		true
	)
	expect(validSelection(bytes(partModel.subarray(0, -1)))).toBe(false)
})

test("2013 LinkedSource properties must also load in Toolbox", () => {
	for (const content of [
		"",
		"<null/>",
		"<url/>",
		"<url></url>",
		"<url>file:///script</url>",
	]) {
		const file = new TextEncoder().encode(
			`<roblox version="4"><Item class="Script"><Properties><Content name="LinkedSource">${content}</Content></Properties></Item></roblox>`
		)
		const accepted = validSelection(file.buffer, "2013")
		expect(accepted).toBe(content === "" || content === "<null/>")
		if (accepted) expect(() => legacyModel(file)).not.toThrow()
		else expect(() => legacyModel(file)).toThrow()
	}
})

test("2013 XML scripts are disabled without changing the rest of the source", () => {
	const encode = (text: string): Uint8Array<ArrayBuffer> =>
		new TextEncoder().encode(text)
	const flag = '<bool name="Disabled">true</bool>'
	const source =
		"<ProtectedString name=\"Source\"><![CDATA[print('</Item><Properties>')\r\n]]></ProtectedString>"
	const wrap = (items: string): string =>
		`<?xml version="1.0"?>\n<roblox version="4"><!-- <Item class="Script"> -->${items}</roblox>`
	for (const [input, output] of [
		[
			'<Item class="Script"/>',
			`<Item class="Script"><Properties>${flag}</Properties></Item>`,
		],
		[
			'<Item class="&#83;cript" name=">"></Item>',
			`<Item class="&#83;cript" name=">"><Properties>${flag}</Properties></Item>`,
		],
		[
			`<Item class="Script"><Properties>${source}<bool name="Disabled">false</bool></Properties></Item>`,
			`<Item class="Script"><Properties>${flag}${source}</Properties></Item>`,
		],
	]) {
		const data = encode(wrap(input))
		expect(legacyModel(data)).toEqual({
			data: encode(wrap(output)),
			scripts: true,
		})
		expect(legacyModel(data, true).data).toEqual(data)
	}
})

test("2013 handles compressed binary script classes and missing Disabled properties", () => {
	const script = instanceClass("LocalScript")
	const inst = chunk("INST", script, literals(script))
	const property = (disabled: number): Buffer =>
		chunk(
			"PROP",
			Buffer.concat([
				u32(0),
				name("Disabled"),
				Buffer.from([2, disabled]),
			])
		)
	const off = Uint8Array.from(model(inst, property(1), parentTable(), end))
	for (const input of [
		Uint8Array.from(model(inst, parentTable(), end)),
		Uint8Array.from(model(inst, property(0), parentTable(), end)),
		off,
	]) {
		const disabled = legacyModel(input)
		expect(disabled.scripts).toBe(true)
		expect(disabled.data).toEqual(off)
		expect(legacyModel(input, true).data).toEqual(input)
	}
})

describe("validateModelUpload XML", () => {
	test("accepts nested instances, scripts, escaped text and multiple selected roots", () => {
		expect(
			validateModelUpload(
				xml(`<?xml version="1.0"?>
<roblox version="4">
	<External>null</External><External>nil</External>
	<Item class="Model" referent="RBX0">
		<Properties><string name="Name">Model &amp; parts</string></Properties>
		<Item class="Part" referent="RBX1" />
		<Item class="Script" referent="RBX2">
			<Properties><ProtectedString name="Source"><![CDATA[if x < 2 then print("<Item class='Workspace'/>") end]]></ProtectedString></Properties>
		</Item>
	</Item>
	<Item class="MeshPart" referent="RBX3"/>
</roblox>`)
			)
		).toBe(true)
	})
	for (const input of [
		"",
		"<html/>",
		"<roblox version='4'/>",
		"<roblox version='4'><Item/></roblox>",
		"<roblox version='3'><Item class='Part'/></roblox>",
		"<roblox version='4' xmlns='urn:example'><Item class='Part'/></roblox>",
		"<roblox version='4' xmlns:x='urn:example'><x:Item class='Part'/></roblox>",
		"<roblox version='4'><Item class='Workspace'/></roblox>",
		"<roblox version='4'><Item class='BadgeService'/></roblox>",
		"<roblox version='4'><Item class='Part' referent='RBX0'/><Item class='Part' referent='RBX0'/></roblox>",
		"<roblox version='4'><Item class='Model'><Item class='ServerStorage'/></Item></roblox>",
		"<roblox version='4'><Item class='Part'>",
		"<roblox version='4'><Item class='Part'></roblox>",
		"<roblox version='4'><Item class='Part'/></roblox><html/>",
		"<roblox version='4'><Item class='Part'/></roblox>extra",
		"<roblox version='4'><junk/><Item class='Part'/></roblox>",
		"<roblox version='4'><Item class='Part'><junk/></Item></roblox>",
		"<roblox version='4'><Item class='Part'>junk</Item></roblox>",
		"<!DOCTYPE roblox [<!ENTITY x SYSTEM 'file:///bad'>]><roblox version='4'><Item class='&x;'/></roblox>",
	])
		test(`rejects malformed or non-model XML: ${input}`, () =>
			expect(validateModelUpload(xml(input))).toBe(false))

	test("rejects deeply nested XML and files above the upload limit", () => {
		expect(
			validateModelUpload(
				xml(
					`<roblox version="4">${'<Item class="Model">'.repeat(257)}${"</Item>".repeat(257)}</roblox>`
				)
			)
		).toBe(false)
		expect(validateModelUpload(new ArrayBuffer(20_000_001))).toBe(false)
	})
})

describe("validateModelUpload binary", () => {
	test("accepts uncompressed and LZ4-compressed chunks with complete instance and parent tables", () => {
		expect(validateModelUpload(bytes(partModel))).toBe(true)
		expect(
			validateModelUpload(
				bytes(
					model(
						chunk("INST", part, literals(part)),
						parentTable(),
						end
					)
				)
			)
		).toBe(true)
	})
	test("accepts LZ4 overlapping back-references in compressed properties", () => {
		const prefix = Buffer.concat([
			u32(0),
			name("Name"),
			Buffer.from([1]),
			u32(30),
			Buffer.from("A"),
		])
		const property = Buffer.concat([prefix, Buffer.alloc(29, "A")])
		const compressed = Buffer.concat([
			Buffer.from([0xff, prefix.length - 15]),
			prefix,
			Buffer.from([1, 0, 5, 0x50]),
			Buffer.from("AAAAA"),
		])
		expect(
			validateModelUpload(
				bytes(
					model(
						chunk("INST", part),
						chunk("PROP", property, compressed),
						parentTable(),
						end
					)
				)
			)
		).toBe(true)
	})
	test("rejects corrupt or incomplete streams", () => {
		for (const data of [
			partModel.subarray(0, 32),
			partModel.subarray(0, -1),
			Buffer.concat([partModel, Buffer.from("trailing")]),
			model(parentTable(), end),
			model(chunk("INST", part), end),
			model(chunk("INST", part), parentTable(0), end),
			model(chunk("INST", part), parentTable(1), end),
			model(chunk("INST", part), chunk("INST", part), parentTable(), end),
			model(chunk("INST", instanceClass("Part", 1)), parentTable(), end),
			model(
				chunk("INST", instanceClass("Model", 0, true)),
				parentTable(),
				end
			),
			model(
				chunk("INST", instanceClass("Workspace")),
				parentTable(),
				end
			),
			model(chunk("INST", part, Buffer.from([0xff])), parentTable(), end),
			model(
				chunk("INST", part, Buffer.from([0x00, 0x00, 0x00])),
				parentTable(),
				end
			),
			model(
				chunk("INST", part),
				parentTable(),
				chunk("END\0", Buffer.from("bad"))
			),
		])
			expect(validateModelUpload(bytes(data))).toBe(false)
		const badSize = Buffer.from(partModel)
		badSize.writeUInt32LE(100_000_001, 40)
		expect(validateModelUpload(bytes(badSize))).toBe(false)
	})
})
