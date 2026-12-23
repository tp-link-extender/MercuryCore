import { describe, expect, test } from "bun:test"
import {
	Buf,
	BufReader,
	Items,
	ItemsMany,
	ItemsOne,
	SerialiseItem,
	SerialiseUint32,
	SerialiseUint64,
} from "./items"
import {
	Currency,
	LimitedAsset,
	Place,
	UnlimitedAsset,
	UnlimitedSource,
} from "./types"

const roundTrip = (items: Items): Items => {
	const reader = new BufReader(items.Serialise())
	const decoded = Items.Deserialise(reader)

	expect(reader.end()).toBe(true)

	return decoded
}

describe("Items", () => {
	test("round-trips empty items", () => {
		const decoded = roundTrip(new Items())

		expect(decoded.IsEmpty()).toBe(true)
	})

	test("reads repeated items once, keeping the last quantity", () => {
		const one = SerialiseItem(new Place(456))
		const many = Buf.concat([
			SerialiseItem(new Currency(1)),
			SerialiseUint64(10n),
			SerialiseItem(new Currency(1)),
			SerialiseUint64(20n),
		])
		const two = SerialiseUint32(2)
		const decoded = Items.Deserialise(
			new BufReader(Buf.concat([two, one, one, two, many]))
		)

		expect(decoded.One.set.size).toBe(1)
		expect([...decoded.Many.map.values()]).toEqual([20n])
	})

	test("round-trips one-per-owner items", () => {
		const items = new Items(
			new ItemsOne([new UnlimitedSource(123), new Place(456)])
		)
		const decoded = roundTrip(items)

		expect([...decoded.One.set].map(i => i.String()).sort()).toEqual([
			"place(456)",
			"unlimited-source(123)",
		])
	})

	test("round-trips many-per-owner quantities", () => {
		const items = new Items(
			undefined,
			new ItemsMany([
				[new Currency(1), 10n],
				[new LimitedAsset(2), 0n],
			])
		)
		const decoded = roundTrip(items)

		expect(
			[...decoded.Many.map].map(([i, qty]) => [i.String(), qty])
		).toEqual([
			["currency(1)", 10n],
			["limited-asset(2)", 0n],
		])
	})
})

describe("ItemsOne", () => {
	test("keeps each item once", () => {
		const item = new UnlimitedSource(1)
		const one = new ItemsOne()

		one.Add(item)
		one.Add(item)

		expect(one.set.size).toBe(1)
		expect(one.Has(item)).toBe(true)
	})

	test("compares items by type and ID, not reference", () => {
		const one = new ItemsOne([new UnlimitedAsset(1)])
		const roundTripped = ItemsOne.Deserialise(
			new BufReader(one.Serialise())
		)

		one.Add(new UnlimitedAsset(1))
		expect(one.set.size).toBe(1)
		expect(one.Has(new UnlimitedAsset(1))).toBe(true)
		expect(one.Has(new UnlimitedAsset(2))).toBe(false)
		expect(roundTripped.Equal(one)).toBe(true)
		expect(roundTripped.Has(new UnlimitedAsset(1))).toBe(true)
	})

	test("rejects items that can't be owned one at a time", () => {
		const bytes = Buf.concat([
			Buf.from([0, 0, 0, 1]),
			SerialiseItem(new Currency(1)),
		])
		const reader = new BufReader(bytes)

		expect(() => ItemsOne.Deserialise(reader)).toThrow(
			"item is not CanOwnOne"
		)
	})
})

describe("ItemsMany", () => {
	test("adds quantities together", () => {
		const item = new Currency(1)
		const many = new ItemsMany()

		many.Add(item, 2n)
		many.Add(item, 3n)

		expect(many.map.get(item)).toBe(5n)
	})

	test("sums quantities across equal instances", () => {
		const many = new ItemsMany()

		many.Add(new Currency(1), 2n)
		many.Add(new Currency(1), 3n)

		expect(many.map.size).toBe(1)
		expect([...many.map.values()][0]).toBe(5n)
		expect(many.Equal(new ItemsMany([[new Currency(1), 5n]]))).toBe(true)
	})

	test("rejects quantities outside uint64 instead of wrapping them", () => {
		const many = new ItemsMany([[new Currency(1), -5n]])

		expect(() => many.Serialise()).toThrow(RangeError)
	})

	test("rejects items that can't be owned many at a time", () => {
		const bytes = Buf.concat([
			Buf.from([0, 0, 0, 1]),
			SerialiseItem(new UnlimitedSource(1)),
		])
		const reader = new BufReader(bytes)

		expect(() => ItemsMany.Deserialise(reader)).toThrow(
			"item is not CanOwnMany"
		)
	})
})

describe("SerialiseItem", () => {
	test("rejects numeric IDs outside uint32 instead of wrapping them", () => {
		expect(() => SerialiseItem(new Currency(2 ** 32))).toThrow(RangeError)
		expect(() => SerialiseItem(new Currency(-1))).toThrow(RangeError)
	})
})

describe("Buf", () => {
	test("reads past the end are rejected", () => {
		const buf = Buf.alloc(2)

		expect(() => buf.readUInt32BE(0)).toThrow("read out of range")
		expect(() => buf.readBigUInt64BE(0)).toThrow("read out of range")
		expect(() => new BufReader(buf).read(3)).toThrow("read out of range")
	})

	test("writes and reads unsigned values", () => {
		const buf = Buf.alloc(12)

		buf.writeUInt32BE(0xdead_beef, 0)
		buf.writeBigUInt64BE(0xffff_ffff_ffff_ffffn, 4)

		expect(buf.readUInt32BE(0)).toBe(0xdead_beef)
		expect(buf.readBigUInt64BE(4)).toBe(0xffff_ffff_ffff_ffffn)
	})
})
