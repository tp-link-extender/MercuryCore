import { error } from "@sveltejs/kit"
import { type } from "arktype"
import {
	changeTradeWithID,
	inventory,
	type Trade,
	type TradeRequest,
} from "economy/api"
import { User } from "economy/types"
import { assetPriceSchema } from "#lib/assetPrice.ts"
import { tradeNotificationTypes } from "#lib/notifications.ts"
import { authorise } from "#lib/server/auth.ts"
import { unequipAsset, wornStatesOf } from "#lib/server/db/character.ts"
import { notify } from "#lib/server/db/notifications.ts"
import { ownerUserOf } from "#lib/server/db/owners.ts"
import { tradeAssets, tradeUser } from "#lib/server/db/trades.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import { ownedAssetsFromInventory } from "#lib/server/ownedAssets.ts"
import { ratelimited, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import { Record } from "#lib/server/surreal.ts"
import {
	closeBannedTrades,
	currentTrades,
} from "#lib/server/tradeModeration.ts"
import { validTrade } from "#lib/trades.ts"
import { command, getRequestEvent } from "$app/server"

const id = /^[0-9a-z]{20}$/
const side = type({
	Copies: type({
		Asset: "100000000 <= number.integer <= 999999999",
		Serial: "1 <= number.integer <= 9007199254740991",
	}).array(),
	Currency: assetPriceSchema,
})
const schema = type({
	Action: "'offer'",
	Give: side,
	Other: "1 <= string <= 64",
	Receive: side,
})
	.or({ Action: "'counter'", Give: side, ID: id, Receive: side })
	.or({ Action: "'accept' | 'decline'", ID: id })
	.onDeepUndeclaredKey("reject")

async function updateAvatar(
	f: typeof fetch,
	owner: string,
	ids: number[]
): Promise<void> {
	if (ids.length === 0) return
	const user = Record("user", owner)
	const states = await wornStatesOf([...new Set(ids)], user)
	if (!states.some(state => state.worn)) return
	const result = await inventory(f, new User(owner))
	if (!result.ok) return
	const owned = ownedAssetsFromInventory(result.value)
	const removed = states.filter(s => s.worn && !owned.ids.has(s.id))
	if (removed.length === 0) return
	for (const item of removed)
		await unequipAsset(Record("asset", item.id), user)
	const profile = await ownerUserOf(owner)
	if (profile) await requestRender(f, "Avatar", owner, profile.username)
}

export const tradeAction = command(schema, async (change: TradeRequest) => {
	const { locals, fetch: f, getClientAddress } = getRequestEvent()
	const { user } = await authorise(locals)
	const actor = new User(user.id)
	if (
		(change.Action === "offer" || change.Action === "counter") &&
		ratelimited("tradeOffer", getClientAddress, 60, 15)
	)
		error(429, tooManyRequestsMessage())
	let previous: Trade | undefined
	if ("ID" in change) {
		const result = await currentTrades(f, actor)
		if (!result.ok) error(500, economyConnFailedMessage())
		previous = result.value.Trades.find(
			t =>
				t.ID === change.ID &&
				t.Status === "pending" &&
				t.Recipient === user.id
		)
		if (!previous) return "rejected" as const
	}
	const other = change.Action === "offer" ? change.Other : previous?.Sender
	if (!other || other === user.id) return "rejected" as const
	if (change.Action !== "decline") {
		const terms =
			change.Action === "offer" || change.Action === "counter"
				? change
				: previous
		if (!terms || !validTrade(terms.Give, terms.Receive))
			return "rejected" as const
		const ids = [
			...new Set(
				[...terms.Give.Copies, ...terms.Receive.Copies].map(
					c => c.Asset
				)
			),
		]
		const [sender, partner, assets] = await Promise.all([
			tradeUser(user.id),
			tradeUser(other),
			tradeAssets(ids),
		])
		if (!sender || !partner || assets.length !== ids.length)
			return "unavailable" as const
	}
	const started = Date.now()
	const { outcome, id: tradeId } = await changeTradeWithID(f, actor, change)
	if (outcome !== "done") return outcome
	// A ban can start between the eligibility check and Economy saving the new offer.
	if (change.Action === "offer" || change.Action === "counter") {
		const status = await closeBannedTrades(
			f,
			new Map([
				[user.id, started],
				[other, started],
			])
		)
		if (status === "failed") return "unknown" as const
		if (status === "closed") return "unavailable" as const
	}
	try {
		await notify(
			Record("user", user.id),
			Record("user", other),
			tradeNotificationTypes[change.Action],
			undefined,
			tradeId ?? ""
		)
	} catch (err) {
		// The trade has already been committed, so a notification failure must not prompt a retry.
		console.error(
			"Failed to send trade notification",
			change.Action,
			tradeId,
			err
		)
	}
	if (change.Action === "accept" && previous)
		try {
			await Promise.all([
				updateAvatar(
					f,
					previous.Sender,
					previous.Give.Copies.map(c => c.Asset)
				),
				updateAvatar(
					f,
					user.id,
					previous.Receive.Copies.map(c => c.Asset)
				),
			])
		} catch (err) {
			console.error(
				"Failed to refresh avatars after trade",
				previous.ID,
				err
			)
		}
	return outcome
})
