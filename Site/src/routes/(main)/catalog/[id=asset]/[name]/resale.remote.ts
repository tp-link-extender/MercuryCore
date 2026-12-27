import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { changeResale, type Outcome, ownsMany, resellers } from "economy/api"
import { LimitedSource, User } from "economy/types"
import { assetPriceSchema as price } from "#lib/assetPrice.ts"
import { supportsLimited } from "#lib/limited.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import { unequipAsset, wornStatesOf } from "#lib/server/db/character.ts"
import { ownerUserOf } from "#lib/server/db/owners.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import requestRender from "#lib/server/requestRender.ts"
import { Record } from "#lib/server/surreal.ts"
import { command, getRequestEvent } from "$app/server"

const listing = /^[0-9a-z]{20}$/
const schema = type({
	change: type({ action: "'listCopy'", price })
		.or({ action: "'cancelResale'", listing })
		.or({ action: "'buyResale'", listing, price }),
	id: "100000000 <= number.integer <= 999999999",
	serial: "1 <= number.integer <= 9007199254740991",
})

async function removeSoldClothing(
	f: typeof fetch,
	src: LimitedSource,
	seller: string
): Promise<void> {
	const user = Record("user", seller)
	const [state] = await wornStatesOf([src.ID], user)
	if (!state?.worn) return
	const copies = await ownsMany(f, new User(seller), src.Create())
	if (!copies.ok || copies.value > 0n) return
	await unequipAsset(Record("asset", src.ID), user)
	const profile = await ownerUserOf(seller)
	if (profile) await requestRender(f, "Avatar", seller, profile.username)
}

export const resaleAction = command(
	schema,
	async ({ id, serial, change }): Promise<Outcome> => {
		const { locals, fetch: f } = getRequestEvent()
		const { user } = await authorise(locals)
		const asset = await assetFind(id)
		if (!asset || !supportsLimited(asset.type))
			error(404, m.asset_not_found())
		if (asset.visibility !== "Visible" && change.action !== "cancelResale")
			error(400, m.asset_not_approved())
		const src = new LimitedSource(id)
		const actor = new User(user.id)
		let seller: string | undefined
		if (change.action === "buyResale") {
			const market = await resellers(f, src, actor)
			if (!market.ok) error(500, economyConnFailedMessage())
			seller = market.value.Offers.find(
				o => o.ID === change.listing
			)?.Seller
		}
		const result = await changeResale(f, src, actor, serial, change)
		if (result === "done" && seller)
			try {
				await removeSoldClothing(f, src, seller)
			} catch (err) {
				console.error("Failed to update avatar after resale", id, err)
			}
		return result
	}
)
