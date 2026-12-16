import { error } from "@sveltejs/kit"
import { prices } from "economy/api"
import type { PageServerLoadEvent } from "./$types"
import assetTypes from "./assetTypes"

const creatable: readonly string[] = assetTypes

export const load = async ({ url, fetch: f }: PageServerLoadEvent) => {
	const assetType = url.searchParams.get("asset")
	// a type this page can't create has no option to select, so reject it rather than quietly showing another type
	if (assetType && !creatable.includes(assetType))
		error(400, `Can't create "${assetType}" assets here`)

	const p = await prices(f)
	// creating an asset makes two sources, one for the image and one for the asset itself.
	// both are charged, so the shown price has to cover both. The Economy service has no free
	// source variant, so staff are charged too and everyone sees the price
	const price = p.ok ? p.value.unlimitedSourcePrice * 2n : 0n

	return {
		assetType,
		price,
	}
}
