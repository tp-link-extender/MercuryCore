import { error, redirect } from "@sveltejs/kit"
import { tradeValues } from "economy/api"
import { LimitedSource, PackageSource, User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { assetPageOf } from "#lib/server/db/catalog.ts"
import { ownerRecordsOf } from "#lib/server/db/owners.ts"
import {
	assetListing,
	assetStock,
	economyConnFailedMessage,
} from "#lib/server/economy.ts"
import {
	assetThumbnailPath,
	fileVersion,
	withAssetIconVersions,
} from "#lib/server/images.ts"
import { packageItems } from "#lib/server/packageItems.ts"
import { Record } from "#lib/server/surreal.ts"
import { couldMatch, encode } from "#lib/urlName.ts"
import type { RequestEvent } from "./$types"

// Functions, so each message is translated in the request's locale
const noTexts = Object.freeze([
	m.comment_cancel,
	m.asset_no_thanks,
	m.asset_reconsidered,
	m.asset_not_really,
	m.asset_nevermind,
])
const failTexts = Object.freeze([
	m.asset_fail_bruh,
	m.asset_fail_okay,
	m.asset_fail_aight,
	m.asset_fail_rip,
	m.asset_fail_aw_man,
])

export async function load({ fetch: f, locals, params }: RequestEvent) {
	const { user } = await authorise(locals)
	const id = Number(params.id)
	const asset = await assetPageOf(id, Record("user", user.id))
	if (!asset) error(404, m.asset_not_found())

	// resolve the source's owner to the profile data the page uses
	const ownerResult = await assetListing(f, id, asset.type)
	if (!ownerResult.ok) {
		console.error("asset owner lookup failed")
		error(500, economyConnFailedMessage())
	}
	const { inPackage, owner, source } = ownerResult.value
	const isOwner = owner?.id === user.id
	// Pending and moderated assets are only shown to their owner and to Catalog Managers and above, so their name and description stay private until approved
	if (asset.visibility !== "Visible" && !isOwner && user.permissionLevel < 3)
		error(404, m.asset_not_found())

	const slug = encode(asset.name)
	if (!couldMatch(asset.name, params.name))
		redirect(302, `/catalog/${id}/${slug}`)

	const [stock, values] = await Promise.all([
		assetStock(f, source, new User(user.id)),
		source instanceof LimitedSource
			? tradeValues(f, [{ ID: id, OriginalPrice: asset.originalPrice }])
			: undefined,
	])
	if (!stock.ok) error(500, economyConnFailedMessage())

	const { market } = stock.value
	const offers = market && asset.visibility === "Visible" ? market.Offers : []
	const sellers = [...new Set(offers.map(offer => offer.Seller))]
	const [profiles] =
		sellers.length > 0
			? await ownerRecordsOf({
					assets: [],
					groups: [],
					users: sellers.map(seller => Record("user", seller)),
				})
			: [[]]
	const byId = new Map(profiles.map(profile => [profile.id, profile]))
	const resale = market
		? {
				canSell: market.CanSell && asset.visibility === "Visible",
				copies: market.Copies,
				offers: offers.map(offer => ({
					id: offer.ID,
					mine: offer.Seller === user.id,
					price: offer.Price,
					seller: byId.get(offer.Seller) ?? null,
					serial: offer.Serial,
				})),
				opensAt: market.OpensAt,
				reserved: market.Reserved ?? [],
			}
		: undefined

	// what the buyer receives along with the package itself
	const items =
		source instanceof PackageSource
			? await withAssetIconVersions(await packageItems(f, id, user.id))
			: []

	return {
		asset: {
			...asset,
			checkedAt: Date.now(),
			forSale:
				asset.visibility === "Visible" &&
				asset.forSale &&
				asset.type !== 1 &&
				!inPackage &&
				stock.value.available,
			iconVersion: await fileVersion(
				assetThumbnailPath(
					id,
					[4, 10].includes(asset.type) ? asset.fileVersion : undefined
				)
			),
			isOwner,
			items,
			limited: stock.value.sale,
			price: BigInt(offers[0]?.Price ?? asset.price),
			resale,
			rtv: values?.ok ? values.value[0]?.RTV : undefined,
		},
		failText: failTexts[Math.floor(Math.random() * failTexts.length)](),
		noText: noTexts[Math.floor(Math.random() * noTexts.length)](),
		owned: stock.value.owned,
		owner: owner?.banned ? null : owner,
		purchaseId: crypto.randomUUID(),
		slug,
		sold: stock.value.sold,
	}
}
