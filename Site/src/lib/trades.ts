import type { Trade, TradeCopy, TradeSide } from "economy/api"
import { validAssetPrice } from "./assetPrice.ts"

export interface TradeAsset {
	id: number
	name: string
	type: number
	value: number
}

export const tradeTabs = ["received", "sent", "completed", "closed"]
const tradePageSize = 20

interface TradePage {
	offset: number
	pages: number
	resultCount: number
	rows: Trade[]
}

export function tradePage(matches: Trade[], page: number): TradePage {
	const offset = (page - 1) * tradePageSize
	return {
		offset,
		pages: Math.max(1, Math.ceil(matches.length / tradePageSize)),
		resultCount: matches.length,
		rows: matches.slice(offset, offset + tradePageSize),
	}
}

export const tradePartnerId = (trade: Trade, user: string): string =>
	trade.Sender === user ? trade.Recipient : trade.Sender

export function searchTrades(
	rows: Trade[],
	user: string,
	profiles: ReadonlyMap<string, string>,
	query: string
): Trade[] {
	const term = query.trim().toLowerCase()
	if (!term) return rows
	return rows.filter(trade =>
		profiles.get(tradePartnerId(trade, user))?.toLowerCase().includes(term)
	)
}

export function tradeTab(trade: Trade, user: string): string | undefined {
	// Economy keeps each superseded offer for history. Only the last offer belongs in the list.
	if (trade.Status === "countered") return
	if (trade.Status === "pending")
		return trade.Sender === user ? "sent" : "received"
	return trade.Status === "completed" ? "completed" : "closed"
}

// A notification can outlive the offer, its position in the list, and several counteroffers.
export function tradeLocation(
	trades: Trade[],
	user: string,
	id: string
): string {
	const offers = new Map(trades.map(trade => [trade.ID, trade]))
	let offer = offers.get(id)
	while (offer?.Status === "countered" && offer.CounterID) {
		offers.delete(offer.ID)
		offer = offers.get(offer.CounterID)
	}
	if (!offer) return "/trades"
	const tab = tradeTab(offer, user)
	if (!tab) return "/trades?tab=closed"
	const index = trades.filter(t => tradeTab(t, user) === tab).indexOf(offer)
	const page = Math.floor(index / tradePageSize) + 1
	return `/trades?tab=${tab}&p=${page}#trade-${offer.ID}`
}

export const copyKey = (copy: TradeCopy): string =>
	`${copy.Asset}-${copy.Serial}`

export function validTrade(give: TradeSide, receive: TradeSide): boolean {
	const keys = new Set<string>()
	for (const side of [give, receive]) {
		if (
			!validAssetPrice(side.Currency) ||
			(side.Copies.length === 0 && !side.Currency)
		)
			return false
		for (const item of side.Copies) {
			const key = copyKey(item)
			if (keys.has(key)) return false
			keys.add(key)
		}
	}
	return keys.size > 0
}

export function itemValue(
	side: TradeSide,
	assets: Map<number, TradeAsset>
): number | undefined {
	let total = 0
	for (const item of side.Copies) {
		const asset = assets.get(item.Asset)
		if (!asset) return
		total += asset.value
	}
	return total
}
