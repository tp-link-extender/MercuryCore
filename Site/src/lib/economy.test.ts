import { describe, expect, test } from "bun:test"
import { Send, Transfer } from "economy/economy"
import { Items, ItemsMany, ItemsOne } from "economy/items"
import {
	Currency,
	Group,
	LimitedAsset,
	Place,
	UnlimitedAsset,
	UnlimitedSource,
	User,
} from "economy/types"
import { itemLabel, type OwnerData, orientTransfer } from "./economy"

const ownerData: OwnerData = Object.freeze({
	assets: { "5": { id: "5", name: "Cool hat" } },
	groups: { g1: { id: "g1", name: "Crew" } },
	users: {},
})

const currency = (qty: bigint) =>
	new Items(undefined, new ItemsMany([[new Currency(1), qty]]))

describe("orientTransfer", () => {
	test("moves a minted transfer's recipient to the side with nothing sent", () => {
		const minted = new Transfer(
			new Send(new User("alice"), new Items()),
			new Send(null, currency(10n))
		)

		const oriented = orientTransfer(minted)
		expect(oriented.Send0.Owner).toBeNull()
		expect(oriented.Send1.Owner).toEqual(new User("alice"))
	})

	test("leaves a purchase in its original order", () => {
		const purchase = new Transfer(
			new Send(new User("alice"), currency(10n)),
			new Send(
				new UnlimitedSource(5),
				new Items(new ItemsOne([new UnlimitedAsset(5)]))
			)
		)

		expect(orientTransfer(purchase)).toBe(purchase)
	})
})

describe("itemLabel", () => {
	test("shows currency with its symbol", () => {
		expect(itemLabel(new Currency(1), 10n, ownerData, "屌")).toBe("屌10")
	})

	test("names an asset from its asset record", () => {
		expect(itemLabel(new UnlimitedAsset(5), null, ownerData, "屌")).toBe(
			"Cool hat"
		)
	})

	test("falls back to the id when there is no asset record", () => {
		expect(itemLabel(new UnlimitedSource(6), null, ownerData, "屌")).toBe(
			"Asset 6"
		)
	})

	test("adds the quantity to many items", () => {
		expect(itemLabel(new LimitedAsset(5), 2n, ownerData, "屌")).toBe(
			"Cool hat ×2"
		)
	})

	test("names groups, falling back to a plain label", () => {
		expect(itemLabel(new Group("g1"), null, ownerData, "屌")).toBe("Crew")
		expect(itemLabel(new Group("zz"), null, ownerData, "屌")).toBe("Group")
	})

	test("labels places by id", () => {
		expect(itemLabel(new Place(7), null, ownerData, "屌")).toBe("Place 7")
	})
})
