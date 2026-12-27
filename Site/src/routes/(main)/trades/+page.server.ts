import { error, redirect } from "@sveltejs/kit"
import { type Trade, type TradeStock, tradeInventory } from "economy/api"
import { User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { ownerRecordsOf } from "#lib/server/db/owners.ts"
import { relationOf, userRecordOf } from "#lib/server/db/social.ts"
import { tradeUser } from "#lib/server/db/trades.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import pageQuery from "#lib/server/pageQuery.ts"
import { valuedAssets } from "#lib/server/rtv.ts"
import { Record } from "#lib/server/surreal.ts"
import { currentTrades } from "#lib/server/tradeModeration.ts"
import {
	searchTrades,
	tradeLocation,
	tradePage,
	tradePartnerId,
	tradeTab,
	tradeTabs,
} from "#lib/trades.ts"
import type { PageServerLoadEvent } from "./$types"

async function tradeProfiles(
	rows: Trade[],
	user: string,
	known?: ReadonlyMap<string, string>
): Promise<Map<string, string>> {
	if (rows.length === 0) return new Map()
	const others = new Set(rows.map(t => tradePartnerId(t, user)))
	if (known) {
		const profiles = new Map<string, string>()
		for (const id of others) {
			const username = known.get(id)
			if (username) profiles.set(id, username)
		}
		return profiles
	}
	const [users] = await ownerRecordsOf({
		assets: [],
		groups: [],
		users: [...others].map(id => Record("user", id)),
	})
	return new Map(users.map(p => [p.id, p.username]))
}

export async function load({ fetch: f, locals, url }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const { page, checkPages } = pageQuery(url)
	const actor = new User(user.id)
	const params = url.searchParams
	const wanted = params.get("tab") ?? ""
	const tab = tradeTabs.includes(wanted) ? wanted : "received"
	const search = params.get("q")?.trim() ?? ""
	const username = (params.get("with") ?? "").trim().slice(0, 64)
	const counter = params.get("counter") ?? ""
	const [result, friends] = await Promise.all([
		currentTrades(f, actor),
		relationOf("friends", Record("user", user.id), {
			includeModerated: false,
			pageSize: 50,
		}),
	])
	if (!result.ok) error(500, economyConnFailedMessage())
	const all = result.value.Trades
	const target = params.get("trade")
	if (target) redirect(303, tradeLocation(all, user.id, target))
	const received = all.filter(t => tradeTab(t, user.id) === "received")
	const previous = counter ? received.find(t => t.ID === counter) : undefined
	const targetId = counter
		? previous?.Sender
		: username
			? (await userRecordOf(username, false))?.id
			: undefined
	const partner =
		typeof targetId === "string" && targetId !== user.id
			? await tradeUser(targetId)
			: undefined
	let mine: TradeStock[] = []
	let theirs: TradeStock[] = []
	if (partner) {
		const [left, right] = await Promise.all([
			tradeInventory(f, actor, actor, counter),
			tradeInventory(f, actor, new User(partner.id), counter),
		])
		if (!left.ok || !right.ok) error(409, m.trade_changed())
		mine = left.value
		theirs = right.value
	}
	const tabRows = partner ? [] : all.filter(t => tradeTab(t, user.id) === tab)
	const names = search ? await tradeProfiles(tabRows, user.id) : undefined
	const matches = names
		? searchTrades(tabRows, user.id, names, search)
		: tabRows
	const { offset, pages, resultCount, rows } = tradePage(matches, page)
	checkPages(pages)
	const ids = [
		...mine.map(s => s.Asset),
		...theirs.map(s => s.Asset),
		...rows.flatMap(t =>
			[...t.Give.Copies, ...t.Receive.Copies].map(c => c.Asset)
		),
	]
	const [values, profiles] = await Promise.all([
		valuedAssets(f, ids),
		tradeProfiles(rows, user.id, names),
	])
	return {
		assets: values,
		available: BigInt(result.value.Available),
		checkedAt: Date.now(),
		friends: friends.users.map(friend => friend.username),
		mine: mine.filter(s => values.has(s.Asset)),
		offset,
		pages,
		partner,
		previous,
		problem:
			!partner && counter
				? m.trade_changed()
				: !partner && username
					? m.trade_invalid_user()
					: "",
		profiles,
		received: received.length,
		resultCount,
		rows,
		search,
		tab,
		theirs: theirs.filter(s => values.has(s.Asset)),
		username,
	}
}
