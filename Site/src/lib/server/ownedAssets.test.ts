import { expect, test } from "bun:test"
import { Items, ItemsMany, ItemsOne } from "economy/items"
import {
	LimitedAsset,
	LimitedSource,
	Package,
	UnlimitedAsset,
} from "economy/types"
import { ownedAssetsFromInventory } from "./ownedAssets.ts"

test("inventory badges identify owned Limited copies independently of sale status", () => {
	const items = new Items(
		new ItemsOne([
			new UnlimitedAsset(1),
			new Package(2),
			new LimitedSource(3),
		]),
		new ItemsMany([
			[new LimitedAsset(4), 3n],
			[new LimitedAsset(5), 0n],
		])
	)
	expect(ownedAssetsFromInventory(items)).toEqual({
		ids: new Set([1, 2, 4]),
		limitedIds: new Set([4]),
	})
})
