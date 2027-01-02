import { expect, test } from "bun:test"
import { OwnersOne } from "economy/economy"
import { Items, ItemsOne } from "economy/items"
import { PackageSource, UnlimitedAsset, User } from "economy/types"
import {
	canInsertAsset,
	insertionTemplate,
	isInsertionRequest,
	requestedAssetId,
} from "./assetInsertion.ts"
import { luaId } from "./loadscript.ts"
import { buildNamedLoadscript } from "./loadscriptFile.ts"
import manifest from "./loadscripts.manifest.json"
import { localTemplate } from "./localTemplate.ts"
import { studioProofSlot } from "./studioInsertion.ts"

const id = 123456789
const place = "987654321"
const runtime = async (): Promise<string> => "current"
const free = Object.freeze({ forSale: true, price: 0, type: 10 })
const paid = Object.freeze({ ...free, price: 1 })
const offsale = Object.freeze({ ...free, forSale: false })

interface EconomyOptions {
	available?: boolean
	bundled?: boolean
	owned?: boolean
	placeOwner?: string
}

const economy = ({
	available,
	bundled,
	owned,
	placeOwner = "creator",
}: EconomyOptions = {}): typeof fetch =>
	(async (input: RequestInfo | URL): Promise<Response> => {
		const route = String(input).split("/").at(-1)
		if (route === "ownersOne") {
			const owners = new OwnersOne()
			if (available == null)
				owners.Add(
					bundled ? new PackageSource(42) : new User("creator")
				)
			return new Response(owners.Serialise().buf)
		}
		if (route === "limitedListings")
			return Response.json([{ Available: available, ID: id }])
		if (route === "placeOwners")
			return Response.json({ [place]: placeOwner })
		if (route === "assetCreators") return Response.json({ [id]: "creator" })
		if (route !== "inventory") throw new Error("Unexpected request")
		const items = new Items(
			new ItemsOne([new UnlimitedAsset(owned ? id : id + 1)])
		)
		return new Response(items.Serialise().buf)
	}) as typeof fetch

test("models and scripts always use insertion checks while ordinary media downloads stay separate", () => {
	const direct = new URLSearchParams()
	const insert = new URLSearchParams("insert=1")
	for (const type of [5, 10, 19, 13, 3, 4]) {
		expect(isInsertionRequest(type, direct)).toBe(type === 5 || type === 10)
		expect(isInsertionRequest(type, insert)).toBe(true)
	}
})

const insert = (
	asset: Parameters<typeof canInsertAsset>[2],
	user?: string,
	options?: EconomyOptions,
	params = new URLSearchParams("insert=1")
): Promise<boolean> =>
	canInsertAsset(economy(options), id, asset, params, user, runtime)

test("only a free listing allows anonymous insertion", async () => {
	for (const type of [5, 10, 19, 13, 3, 4]) {
		expect(await insert({ ...free, type })).toBe(true)
		expect(await insert({ ...paid, type })).toBe(false)
		expect(await insert({ ...offsale, type })).toBe(false)
	}
})

test("a zero price does not make package contents or sold-out limiteds public", async () => {
	const gear = { ...free, type: 19 }
	expect(await insert(free, undefined, { bundled: true })).toBe(false)
	expect(await insert(gear, undefined, { available: false })).toBe(false)
	expect(await insert(gear, undefined, { available: true })).toBe(true)
})

test("paid and off-sale assets require the creator or a copy owner in Studio", async () => {
	const spoofed = new URLSearchParams(
		"place=987654321&userId=creator&price=0"
	)
	for (const asset of [paid, offsale]) {
		expect(await insert(asset, "other", {}, spoofed)).toBe(false)
		expect(await insert(asset, "creator")).toBe(true)
		expect(await insert(asset, "buyer", { owned: true })).toBe(true)
	}
})

test("2013 play tests can use a verified Studio owner without a game cookie", async () => {
	const params = new URLSearchParams("insert=1&studioProof=verified")
	const check = (
		asset: Parameters<typeof canInsertAsset>[2],
		user: string,
		owned = false,
		cookieUser?: string
	): Promise<boolean> =>
		canInsertAsset(
			economy({ owned }),
			id,
			asset,
			params,
			cookieUser,
			runtime,
			async proof => (proof === "verified" ? user : undefined)
		)
	for (const asset of [paid, offsale]) {
		expect(await check(asset, "creator")).toBe(true)
		expect(await check(asset, "buyer", true)).toBe(true)
		expect(await check(asset, "other")).toBe(false)
		expect(await check(asset, "creator", false, "other")).toBe(true)
		expect(await check(asset, "other", false, "creator")).toBe(false)
	}
	for (const proof of ["expired", "", studioProofSlot]) {
		params.set("studioProof", proof)
		expect(await check(offsale, "creator", false, "creator")).toBe(false)
		expect(await check(offsale, "creator")).toBe(false)
		expect(await check(free, "other")).toBe(true)
	}
	params.set("studioProof", "verified")
	params.set("insertTicket", "invalid")
	expect(await check(offsale, "creator")).toBe(false)
	params.delete("insertTicket")
	params.delete("insert")
	expect(await check(offsale, "creator", false, "creator")).toBe(false)
})

test("2013 insertion templates reserve space for a proof only in Studio", () => {
	const template = "asset?id=%%d"
	expect(insertionTemplate(template, undefined, undefined, true)).toBe(
		`${template}&insert=1&studioProof=${studioProofSlot}`
	)
	expect(insertionTemplate(template, place, "current", true)).toBe(
		insertionTemplate(template, place, "current")
	)
	expect(insertionTemplate(template)).toBe(`${template}&insert=1`)
})

test("forwarded client requests cannot borrow a Studio session or a host ticket", async () => {
	const host = insertionTemplate("asset?id=%%d", place, "current")
	for (const query of ["insert=1", host.split("?")[1]]) {
		const params = new URLSearchParams(query)
		params.set("clientinsert", "1")
		expect(await insert(offsale, "creator", {}, params)).toBe(false)
		expect(await insert(free, undefined, {}, params)).toBe(true)
		params.set("clientinsert", "0")
		expect(await insert(offsale, "creator", {}, params)).toBe(true)
	}
})

test("only a current host ticket can use the place owner's assets", async () => {
	const url = insertionTemplate("asset?id=%%d", place, "current")
	expect(url).not.toContain("current")
	const params = new URLSearchParams(url.split("?")[1])
	const other = { placeOwner: "other" }
	expect(await insert(paid, undefined, {}, params)).toBe(true)
	expect(await insert(paid, "creator", other, params)).toBe(false)
	expect(
		await insert(paid, undefined, { ...other, owned: true }, params)
	).toBe(true)
	const stale = insertionTemplate("asset?id=%%d", place, "previous")
	const expired = new URLSearchParams(stale.split("?")[1])
	expect(await insert(paid, "creator", {}, expired)).toBe(false)
	params.set("place", "111111111")
	expect(await insert(paid, undefined, {}, params)).toBe(false)
})

const hostTemplate = await localTemplate(
	"../data/server/loadscripts/host.lua",
	manifest.host
)
test.skipIf(!hostTemplate)(
	"the 2013 host avoids the engine's id rewrite and keeps the ticket",
	async () => {
		const script = await buildNamedLoadscript(
			"host",
			{
				BASE_URL: "mercs.dev",
				MAP_LOCATION: "rbxasset://studio-map-1.rbxl",
				PERSISTENCE_URL: "http://127.0.0.1:64990/studio/test/",
				PLACE_ID: luaId(Number(place)),
				SERVER_PORT: 53640,
				SERVER_PRESENCE_URL: "",
				SERVER_TICKET: "current",
			},
			{ place: Number(place), ticket: "current" }
		)
		const query = script.match(/asset\?(mercuryInsert=%%d&[^'"]+)/)?.[1]
		if (!query) throw new Error("Missing hosted InsertService URL")
		const params = new URLSearchParams(
			`${query.replace("%%d", String(id))}&serverplaceid=0`
		)
		expect(params.has("id")).toBe(false)
		expect(requestedAssetId(params)).toBe(String(id))
		expect(await insert(offsale, undefined, {}, params)).toBe(true)
		const other = { placeOwner: "other" }
		expect(await insert(offsale, undefined, other, params)).toBe(false)
		expect(await insert(free, undefined, other, params)).toBe(true)
		params.set("id", "111111111")
		expect(requestedAssetId(params)).toBeNull()
		params.delete("id")
		params.delete("insertTicket")
		expect(requestedAssetId(params)).toBeNull()
		expect(requestedAssetId(new URLSearchParams(`id=${id}`))).toBe(
			String(id)
		)
	}
)

for (const name of ["host", "host2016", "join", "studio", "visit"]) {
	const file = Bun.file(`../data/server/loadscripts/${name}.lua`)
	test.skipIf(!(await file.exists()))(
		`${name} marks InsertService downloads`,
		async () => {
			if (name === "studio" || name === "visit") {
				const script =
					name === "studio"
						? await buildNamedLoadscript("studio", {})
						: await buildNamedLoadscript("visit", { PLACE_ID: 0 })
				expect(script).toContain(
					`asset?id=%d&insert=1&studioProof=${studioProofSlot}`
				)
			}
			expect(insertionTemplate(await file.text())).toMatch(
				/asset\?id=%%?d&insert=1/
			)
		}
	)
}
