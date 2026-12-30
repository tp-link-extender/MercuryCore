import { error } from "@sveltejs/kit"
import { type } from "arktype"
import { ownsMany, ownsOne } from "economy/api"
import {
	Package as EconPackage,
	UnlimitedAsset as EconUnlimitedAsset,
	User as EconUser,
	LimitedAsset,
} from "economy/types"
import sharp from "sharp"
import { brickColours } from "#lib/brickColours.ts"
import {
	allowedTypes,
	bodyParts,
	oneEquippable,
	packageWearable,
} from "#lib/character.ts"
import { m } from "#lib/paraglide/messages.js"
import { assetRegex, idRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import { avatarOf, paintBody } from "#lib/server/db/appearance.ts"
import {
	equipAsset,
	equipDataOf,
	unequipAsset,
	unequipPackage,
} from "#lib/server/db/character.ts"
import { editOutfit, saveOutfit, wearOutfit } from "#lib/server/db/outfits.ts"
import { economyConnFailedMessage, ownedAssets } from "#lib/server/economy.ts"
import { avatarPath } from "#lib/server/images.ts"
import { packageItems } from "#lib/server/packageItems.ts"
import { ratelimitKey, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import { Record } from "#lib/server/surreal.ts"
import { idTest } from "#lib/typeTests.ts"
import { command, getRequestEvent } from "$app/server"

import { outfitSchema } from "./outfitSchema.ts"

const equipSchema = type({
	id: idTest,
})

function limit(user: SessionUser): void {
	if (ratelimitKey("character", user.id, 30, 30))
		error(429, tooManyRequestsMessage())
}

async function getEquipData(id: string, requireVisible = true) {
	const { fetch: f, locals } = getRequestEvent()
	const { user } = await authorise(locals)

	limit(user)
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

export const equip = command(equipSchema, async ({ id }) => {
	const { user, asset, id: assetId } = await getEquipData(id)

	let children = [{ id: assetId, type: asset.type }]
	if (asset.type === 32) {
		const items = await packageItems(
			getRequestEvent().fetch,
			assetId,
			user.id
		)
		children = items.filter(
			item =>
				item.owned &&
				item.visibility === "Visible" &&
				packageWearable.includes(item.type)
		)
		if (!children.length) error(400, m.asset_package_nothing_to_equip())
		if (children.filter(item => item.type === 8).length > 3)
			error(400, m.asset_hat_limit())
	}
	await equipAsset({
		asset: Record("asset", assetId),
		children: children.map(child => Record("asset", child.id)),
		conflicting: children
			.map(child => child.type)
			.filter(type => oneEquippable.includes(type)),
		user: Record("user", user.id),
	})
	return rerender(user)
})

export const unequip = command(equipSchema, async ({ id }) => {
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

export const paint = command(
	type({
		"+": "delete",
		Head: "number",
		LeftArm: "number",
		LeftLeg: "number",
		RightArm: "number",
		RightLeg: "number",
		Torso: "number",
	}),
	async colours => {
		const { user } = await authorise(getRequestEvent().locals)
		limit(user)
		if (
			!bodyParts.every(part =>
				(brickColours as readonly number[]).includes(colours[part])
			)
		)
			error(400, m.asset_invalid_body_colour())
		await paintBody(user.id, colours)
		return rerender(user)
	}
)

export const regenerate = command(async () => {
	const { user } = await authorise(getRequestEvent().locals)
	if (ratelimitKey("regen", user.id, 2)) error(429, tooManyRequestsMessage())
	return rerender(user)
})

export const changeOutfit = command(
	outfitSchema,
	async ({ action, id, name }) => {
		const { locals, fetch: f } = getRequestEvent()
		const { user } = await authorise(locals)
		limit(user)
		if (action === "clear") {
			await wearOutfit(user.id)
			return rerender(user)
		}
		const title = name?.trim() ?? ""
		if (
			(action === "rename" || action === "save") &&
			(!title || title.length > 32)
		)
			error(400, m.character_name_error())
		if (action !== "save" && (!id || !idRegex.test(id)))
			error(400, m.character_missing())
		if (action === "wear") {
			const owned = await ownedAssets(f, user.id)
			if (!owned.ok) error(500, economyConnFailedMessage())
			if (!(await wearOutfit(user.id, id, [...owned.value.ids])))
				error(409, m.character_unavailable())
			return rerender(user)
		}
		if (action === "rename" || action === "delete") {
			if (!id || !(await editOutfit(user.id, id, action, title)))
				error(404, m.character_missing())
			return true
		}
		const avatar = await avatarOf(user.username)
		if (!avatar?.current || !avatar.version)
			error(409, m.character_regenerate())
		const body = `${avatarPath(user.id, avatar.version)}-body.png`
		const thumbnail = await sharp(body).resize(256, 256).webp().toBuffer()
		if (
			!(await saveOutfit(
				user.id,
				action === "save" ? undefined : id,
				title,
				thumbnail.toString("base64"),
				avatar.version
			))
		)
			error(409, m.character_regenerate())
		return true
	}
)
