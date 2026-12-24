import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { ownsMany, ownsOne } from "economy/api"
import {
	Package as EconPackage,
	UnlimitedAsset as EconUnlimitedAsset,
	User as EconUser,
	LimitedAsset,
} from "economy/types"
import { brickColours } from "#lib/brickColours.ts"
import {
	allowedTypes,
	isBodyPart,
	oneEquippable,
	packageConflicting,
	packageWearable,
} from "#lib/character.ts"
import { m } from "#lib/paraglide/messages.js"
import { assetRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import { paintBodyPart } from "#lib/server/db/appearance.ts"
import {
	equipAsset,
	equipDataOf,
	equipPackage,
	unequipAsset,
	unequipPackage,
} from "#lib/server/db/character.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import { packageItems } from "#lib/server/packageItems.ts"
import { ratelimited, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import { Record } from "#lib/server/surreal.ts"
import { idTest } from "#lib/typeTests.ts"
import { form, getRequestEvent } from "$app/server"

const equipSchema = type({
	id: idTest,
})

const paintSchema = type({
	c: "string",
	p: "string",
})

async function getEquipData(id: string, requireVisible = true) {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)

	if (!assetRegex.test(id)) error(400, m.asset_invalid_id({ id }))
	const assetId = Number(id)

	const asset = await equipDataOf(assetId)
	if (!asset) error(404, m.asset_item_not_found())

	// packages are their own item type in the ledger, so ownership has to be checked against Package rather than UnlimitedAsset
	const o = new EconUser(user.id)
	const i =
		asset.type === 32
			? new EconPackage(assetId)
			: new EconUnlimitedAsset(assetId)
	const owns = await ownsOne(f, o, i)
	if (!owns.ok) {
		console.error("ownsOne failed")
		error(500, economyConnFailedMessage())
	}
	if (!owns.value) {
		if (asset.type === 32) error(400, m.asset_not_owned())
		const copies = await ownsMany(f, o, new LimitedAsset(assetId))
		if (!copies.ok) error(500, economyConnFailedMessage())
		if (copies.value <= 0) error(400, m.asset_not_owned())
	}

	if (!allowedTypes.includes(asset.type)) error(400, m.asset_cannot_equip())
	if (requireVisible && asset.visibility !== "Visible")
		error(400, m.asset_not_approved())

	return { asset, id: assetId, user }
}

// best effort: the equip or paint already committed, so a render failure must not report the whole action as failed
async function rerender(user: SessionUser): Promise<boolean> {
	const { fetch: f } = getRequestEvent()
	try {
		await requestRender(f, "Avatar", user.id, user.username, true)
		return true
	} catch (e) {
		console.error("Avatar render request failed", e)
		return false
	}
}

export const equipForm = form(equipSchema, async ({ id }, issues) => {
	const { user, asset, id: assetId } = await getEquipData(id)

	// Packages simply equip the user with every item inside them
	if (asset.type === 32) {
		const { fetch: f } = getRequestEvent()
		const items = await packageItems(f, assetId, user.id)
		const children = items.filter(
			item =>
				item.owned &&
				item.visibility === "Visible" &&
				packageWearable.includes(item.type)
		)
		if (children.length === 0)
			return issues(m.asset_package_nothing_to_equip())

		await equipPackage({
			children: children.map(item => Record("asset", item.id)),
			conflicting: [
				...new Set(
					// slots that package items occupy are replaced wholesale
					children
						.map(item => item.type)
						.filter(itemType =>
							packageConflicting.includes(itemType)
						)
				),
			],
			user: Record("user", user.id),
		})

		return rerender(user)
	}

	// the 3-hat cap is enforced inside the equip transaction
	const equipped = await equipAsset({
		asset: Record("asset", assetId),
		isHat: asset.type === 8,
		type: oneEquippable.includes(asset.type) ? asset.type : undefined,
		user: Record("user", user.id),
	})
	if (!equipped) return issues(m.asset_hat_limit())

	return rerender(user)
})

export const unequipForm = form(equipSchema, async ({ id }) => {
	// a worn item can always be removed, even if it was re-uploaded and is awaiting approval again
	const { user, asset, id: assetId } = await getEquipData(id, false)

	// Unequipping a package unequips everything inside it
	if (asset.type === 32) {
		const { fetch: f } = getRequestEvent()
		const items = await packageItems(f, assetId, user.id)
		// no visibility filter here (unlike equip): a worn item can always be removed, even if a child was re-uploaded and is pending approval again
		const children = items
			.filter(item => item.owned && packageWearable.includes(item.type))
			.map(item => Record("asset", item.id))

		await unequipPackage({
			children,
			user: Record("user", user.id),
		})

		return rerender(user)
	}

	await unequipAsset(Record("asset", assetId), Record("user", user.id))

	return rerender(user)
})

export const paintForm = form(paintSchema, async ({ c, p }, issues) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals)

	const bodyColour = Number(c)
	if (
		!(brickColours as readonly number[]).includes(bodyColour) ||
		!isBodyPart(p)
	)
		return issues(m.asset_invalid_body_colour())

	await paintBodyPart(user.id, p, bodyColour)

	return rerender(user)
})

export const regenForm = form(async () => {
	const { locals, getClientAddress } = getRequestEvent()
	const { user } = await authorise(locals)

	if (ratelimited("regen", getClientAddress, 2))
		error(429, tooManyRequestsMessage())

	// reported back so the page can say when the render didn't finish, instead of leaving the avatar as it was
	return { rendered: await rerender(user) }
})
