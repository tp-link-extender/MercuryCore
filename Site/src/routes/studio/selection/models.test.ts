import { expect, test } from "bun:test"
import { rejects } from "node:assert/strict"
import { createHash } from "node:crypto"
import { validSelection } from "../toolbox/legacyModel.server.ts"
import {
	issueForm,
	modelDetails,
	modelPublicationHash,
	revision,
	submitForm,
} from "./models.server.ts"

const row = {
	fileVersion: "old",
	id: 123456789,
	name: "Example",
	type: 10,
	visibility: "Visible",
}

test("2013 XML models accept embedded source but reject local files, linked code and services", () => {
	const xml = (property: string): ArrayBuffer =>
		new TextEncoder().encode(
			`<roblox version="4"><Item class="Model"><Item class="Script"><Properties>${property}</Properties></Item></Item></roblox>`
		).buffer
	const embedded = xml(
		'<ProtectedString name="Source"><![CDATA[print("Tree")]]></ProtectedString><Content name="LinkedSource"><null/></Content>'
	)
	expect(validSelection(embedded, "2013")).toBe(true)
	expect(validSelection(embedded, "2016")).toBe(false)
	expect(
		validSelection(
			xml(
				'<Content name="LinkedSource"><url>rbxassetid://123456789</url></Content>'
			),
			"2013"
		)
	).toBe(false)
	expect(
		validSelection(
			xml(
				'<Content name="Texture"><url>fi&#108;e:///local.png</url></Content>'
			),
			"2013"
		)
	).toBe(false)
	expect(
		validSelection(
			new TextEncoder().encode(
				'<roblox version="4"><Item class="Workspace"/></roblox>'
			).buffer,
			"2013"
		)
	).toBe(false)
})

test("replacement confirmation is specific to the creator, model, version and moderation state", () => {
	const current = revision("alice", row)
	expect(revision("bob", row)).not.toBe(current)
	for (const change of [
		{ id: 123456780 },
		{ fileVersion: "new" },
		{ name: "renamed" },
		{ visibility: "Pending" },
	])
		expect(revision("alice", { ...row, ...change })).not.toBe(current)
})

const noLimit = (): void => {}
const published = { id: 123456789, visibility: "Pending" }
const publish = () => Promise.resolve(published)

test("publication binds the account, fee and payload and shares simultaneous attempts", async () => {
	const id = issueForm("alice", "7", 0) ?? ""
	expect(submitForm(id, "bob", "7", "a", noLimit, publish, 1)).toBeUndefined()
	expect(
		submitForm(id, "alice", "8", "a", noLimit, publish, 1)
	).toBeUndefined()
	const pending = submitForm(id, "alice", "7", "a", noLimit, publish, 1)
	expect(submitForm(id, "alice", "7", "a", noLimit, publish, 2)).toBe(pending)
	expect(
		submitForm(id, "alice", "7", "b", noLimit, publish, 2)
	).toBeUndefined()
	expect(await pending).toEqual(published)
	expect(
		submitForm(id, "alice", "7", "a", noLimit, publish, 3)
	).toBeUndefined()
	expect(
		submitForm(
			issueForm("alice", "7", 0) ?? "",
			"alice",
			"7",
			"a",
			noLimit,
			publish,
			1800000
		)
	).toBeUndefined()
})

test("a failed publication retains its transfer and source for an identical retry", async () => {
	const id = issueForm("creator", "0", 0) ?? ""
	let checks = 0
	const check = (): void => {
		checks++
	}
	const failure = submitForm(
		id,
		"creator",
		"0",
		"file",
		check,
		attempt => {
			attempt.sourceId = published.id
			return Promise.reject(new Error("offline"))
		},
		1
	)
	if (!failure) throw new Error("Expected an issued form")
	await rejects(failure, /offline/)
	expect(
		submitForm(id, "creator", "0", "changed", check, publish, 2)
	).toBeUndefined()
	const retry = submitForm(
		id,
		"creator",
		"0",
		"file",
		check,
		attempt => {
			expect(attempt.sourceId).toBe(published.id)
			expect(attempt.started).toBe(1)
			return publish()
		},
		3
	)
	expect(await retry).toEqual(published)
	expect(checks).toBe(1)
})

test("opening new dialogs retires only the creator's oldest abandoned forms", async () => {
	const other = issueForm("other", "0") ?? ""
	const ids = Array.from({ length: 9 }, () => issueForm("creator", "0") ?? "")
	expect(
		submitForm(ids[0], "creator", "0", "a", noLimit, publish)
	).toBeUndefined()
	expect(
		await submitForm(ids[8], "creator", "0", "a", noLimit, publish)
	).toEqual(published)
	expect(
		await submitForm(other, "other", "0", "a", noLimit, publish)
	).toEqual(published)
})

test("model settings match Site limits and keep sale price separate from creation fee", () => {
	const valid = new URLSearchParams(
		"name=Tree+%26+House&salePrice=0&price=45"
	)
	expect(modelDetails(valid)).toEqual({
		description: "",
		forSale: true,
		name: "Tree & House",
		price: 0,
	})
	for (const price of ["1000", "999999999"]) {
		const fields = new URLSearchParams(valid)
		fields.set("salePrice", price)
		expect(modelDetails(fields)?.price).toBe(Number(price))
	}
	for (const name of ["x", "xx", "a".repeat(50)]) {
		const fields = new URLSearchParams(valid)
		fields.set("name", ` ${name} `)
		expect(modelDetails(fields)?.name).toBe(name)
	}
	for (const [key, value] of [
		["name", ""],
		["name", "   "],
		["name", "a".repeat(51)],
		["description", "x".repeat(1001)],
		["salePrice", "1000000000"],
		["salePrice", "-1"],
		["salePrice", "1.5"],
		["salePrice", ""],
		["forSale", ""],
		["forSale", "no"],
	]) {
		const fields = new URLSearchParams(valid)
		fields.set(key, value)
		expect(modelDetails(fields)).toBeUndefined()
	}
})

test("model publication accepts both sale choices and preserves existing on-sale retry hashes", () => {
	const settings = "name=Tree+%26+House&salePrice=45&price=0"
	const bytes = new TextEncoder().encode("model").buffer
	const oldHash = createHash("sha256")
		.update(JSON.stringify(["2016", "Tree & House", "", 45]))
		.update(new Uint8Array(bytes))
		.digest("hex")
	for (const flags of ["", "&forSale=true", "&forSale=false&forSale=true"]) {
		const details = modelDetails(new URLSearchParams(`${settings}${flags}`))
		if (!details) throw new Error("Expected valid on-sale model settings")
		expect(details.forSale).toBe(true)
		expect(modelPublicationHash("2016", details, bytes)).toBe(oldHash)
	}
	const offSale = modelDetails(
		new URLSearchParams(`${settings}&forSale=false`)
	)
	if (!offSale) throw new Error("Expected valid off-sale model settings")
	expect(offSale.forSale).toBe(false)
	expect(offSale.price).toBe(45)
	expect(modelPublicationHash("2016", offSale, bytes)).not.toBe(oldHash)
	for (const flags of [
		"&forSale=false&forSale=false",
		"&forSale=true&forSale=false",
		"&forSale=invalid&forSale=true",
		"&forSale=false&forSale=true&forSale=true",
	])
		expect(
			modelDetails(new URLSearchParams(`${settings}${flags}`))
		).toBeUndefined()
})
