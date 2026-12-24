import type { Transfer } from "economy/economy"
import type { Quantity } from "economy/items"
import {
	Currency,
	Group,
	type Item,
	LimitedAsset,
	LimitedSource,
	type NumericItem,
	Package,
	PackageSource,
	Place,
	UnlimitedAsset,
	UnlimitedSource,
} from "economy/types"
import { m } from "#lib/paraglide/messages.js"

interface StrID {
	id: string
}
export interface UserData extends BasicUser, StrID {}
interface StrIDName extends StrID {
	name: string
}
export type GroupData = StrIDName
/** An asset record, which shares its numeric id with the sources, packages and assets that issue it. */
export type AssetData = StrIDName

export interface OwnerData {
	assets: { [id: string]: AssetData }
	groups: { [id: string]: GroupData }
	users: { [id: string]: UserData }
}

/** Whether an item is named by an asset record, through the id it shares with that record. */
export const isAssetLike = (i: Item): i is NumericItem =>
	i instanceof UnlimitedAsset ||
	i instanceof LimitedAsset ||
	i instanceof Package ||
	i instanceof UnlimitedSource ||
	i instanceof LimitedSource ||
	i instanceof PackageSource

/** The plain name of an owner or item that isn't a user or a currency, such as "Cool hat" or "Group". */
export const nameOf = (i: Item, od: OwnerData): string => {
	if (i instanceof Group) return od.groups[i.ID]?.name ?? m.lib_group()
	if (isAssetLike(i)) {
		const id = i.ID
		return (
			od.assets[String(id)]?.name ??
			m.lib_asset_numbered({ id: String(id) })
		)
	}
	if (i instanceof Place) return m.lib_place_numbered({ id: String(i.ID) })
	return m.lib_unknown_item()
}

/** The text for one entry in a transfer's items, such as "屌10" or "Cool hat ×2". */
export const itemLabel = (
	i: Item,
	qty: Quantity | null,
	od: OwnerData,
	currencySymbol: string
): string => {
	if (i instanceof Currency) return `${currencySymbol}${qty}`
	return qty === null ? nameOf(i, od) : `${nameOf(i, od)} ×${qty}`
}

/** Puts the side that sends items first, so each row reads from its sender to its recipient. A mint or stipend stores its recipient on the side with nothing sent, so this swaps it. */
export const orientTransfer = (t: Transfer): Transfer =>
	t.Send0.Items.IsEmpty() && !t.Send1.Items.IsEmpty() ? t.Swap() : t
