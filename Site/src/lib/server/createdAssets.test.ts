import { expect, test } from "bun:test"
import { Items, ItemsMany, ItemsOne, SerialiseItem } from "economy/items"
import {
	LimitedAsset,
	LimitedSource,
	Package,
	PackageSource,
	UnlimitedAsset,
	UnlimitedSource,
	User,
} from "economy/types"
import { createdAssetIds, createdIdsFromInventory } from "./createdAssets.ts"

test("Library recognises source ownership without expanding excluded packages", async () => {
	const items = new Items(
		new ItemsOne([
			new UnlimitedSource(41),
			new LimitedSource(42),
			new PackageSource(43),
		])
	)
	const stub = Object.assign(
		(): never => {
			throw new Error("Unexpected package lookup")
		},
		{ preconnect: fetch.preconnect }
	)
	expect(
		await createdIdsFromInventory(stub, items, { includePackages: false })
	).toEqual({ ok: true, value: new Set([41, 42]) })
})

test("finds the user's asset sources, including components of owned package sources", async () => {
	const pkg = new PackageSource(6)
	const user = new User("creator")
	const inventory = new Items(
		new ItemsOne([
			new UnlimitedSource(1),
			new LimitedSource(2),
			new UnlimitedAsset(3),
			new Package(4),
			pkg,
		]),
		new ItemsMany([[new LimitedAsset(5), 1n]])
	)
	const contents = new Items(
		new ItemsOne([
			pkg.Create(),
			new UnlimitedAsset(7),
			new Package(8),
			new UnlimitedAsset(9),
		])
	)
	const stub = Object.assign(
		(input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
			const route = new URL(input instanceof Request ? input.url : input)
				.pathname
			if (route === "/inventory") {
				expect(init?.body).toEqual(SerialiseItem(user).buf)
				return Promise.resolve(new Response(inventory.Serialise().buf))
			}
			expect(route).toBe("/packageContents")
			expect(init?.body).toEqual(SerialiseItem(pkg).buf)
			return Promise.resolve(new Response(contents.Serialise().buf))
		},
		{ preconnect: fetch.preconnect }
	)
	expect(await createdAssetIds(stub, user.ID)).toEqual({
		ok: true,
		value: new Set([1, 2, 7, 9]),
	})
})

test("reports an Economy failure instead of returning an incomplete library", async () => {
	const stub = Object.assign(
		(input: RequestInfo | URL): Promise<Response> => {
			const route = new URL(input instanceof Request ? input.url : input)
				.pathname
			if (route !== "/inventory")
				return Promise.resolve(new Response(null, { status: 503 }))
			return Promise.resolve(
				new Response(
					new Items(new ItemsOne([new PackageSource(1)])).Serialise()
						.buf
				)
			)
		},
		{ preconnect: fetch.preconnect }
	)
	expect(await createdAssetIds(stub, "creator")).toEqual({ ok: false })
})
