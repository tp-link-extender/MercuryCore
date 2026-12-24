import { error } from "@sveltejs/kit"
import { type Outcome, purchase } from "economy/api"
import { User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { assetForSale } from "#lib/server/db/catalog.ts"
import { notify } from "#lib/server/db/notifications.ts"
import { find } from "#lib/server/db/records.ts"
import { assetListing, economyConnFailedMessage } from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"

/**
 * Catalog and Studio both confirm the displayed price before using the Economy ledger.
 * @param purchaseId Identifies this attempt to buy. If the outcome is unknown, then trying again with the same ID can't charge twice.
 */
export async function purchaseAsset(
	f: typeof fetch,
	user: SessionUser,
	id: number,
	shownPrice: string,
	purchaseId: string,
	allowedTypes?: readonly number[]
): Promise<Outcome | "changed"> {
	const assetExists = await find("asset", id)
	if (!assetExists) error(404)

	const asset = await assetForSale(id)
	if (!asset || (allowedTypes && !allowedTypes.includes(asset.type)))
		error(404, m.server_not_found())
	if (asset.visibility !== "Visible") error(400, m.server_item_not_approved())
	// Images are the textures of other items, and older ones were created as for sale
	if (!asset.forSale || asset.type === 1)
		error(400, m.server_item_not_for_sale())

	// The buyer confirms the price they were shown, so a price change after they opened the dialog can't charge them more
	if (shownPrice !== String(asset.price)) return "changed"

	// resolve the owner before charging, so a notification lookup can't fail after a successful purchase
	const listing = await assetListing(f, id, asset.type)
	if (!listing.ok) error(500, economyConnFailedMessage())
	const { inPackage, owner, source } = listing.value
	// It may have been put on sale before this was refused in its settings
	if (inPackage) error(400, m.catalog_package_item_purchase())

	// packages are sold through the Economy service as a bundle: the buyer pays once and receives the package plus everything inside it, so there's nothing to write here
	const outcome = await purchase(
		f,
		new User(user.id),
		source,
		BigInt(asset.price),
		purchaseId
	)
	if (outcome === "unknown")
		console.error("Purchase not confirmed", { id, purchaseId })
	if (outcome !== "done") return outcome

	if (owner && user.id !== owner.id)
		try {
			await notify(
				Record("user", user.id),
				Record("user", owner.id),
				"ItemPurchase",
				`${user.username} just purchased your item ${asset.name}`,
				String(id)
			)
		} catch (err) {
			// The ledger has already completed the purchase.
			console.error("Failed to notify seller of asset purchase", id, err)
		}
	return outcome
}
