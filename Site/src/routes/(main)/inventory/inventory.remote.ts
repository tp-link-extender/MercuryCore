import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { inventory } from "economy/api"
import { type CanOwnOne, Package, UnlimitedAsset, User } from "economy/types"
import { authorise } from "#lib/server/auth.ts"
import { inventoryAssetsOf } from "#lib/server/db/inventory.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent, query } from "$app/server"

const getAssetSchema = type("number")

async function getInventory(): Promise<CanOwnOne[]> {
	const { fetch: f, locals } = getRequestEvent()

	const { user } = await authorise(locals)

	const u = new User(user.id)
	const inv = await inventory(f, u)
	// oxlint-disable-next-line typescript/only-throw-error -- SvelteKit error() returns a valid response object
	if (!inv.ok) throw error(500, "failed to fetch inventory")

	return [...inv.value.One]
}

interface Asset {
	iconVersion: string
	id: number
	name: string
	price: number
	type: number
}

interface AssetBigInt {
	iconVersion: string
	id: number
	name: string
	price: bigint
	type: number
}

const assetToBigInt = (a: Asset): AssetBigInt => ({
	...a,
	price: BigInt(a.price),
})

async function getOwnedAssets(): Promise<AssetBigInt[]> {
	const ids = (await getInventory())
		.filter(i => i instanceof UnlimitedAsset || i instanceof Package)
		.map(i => Record("asset", i.ID))

	const assets = await inventoryAssetsOf(ids)
	return assets.map(assetToBigInt)
}

export const getAsset = query(getAssetSchema, async t =>
	(await getOwnedAssets()).filter(a => a.type === t)
)
