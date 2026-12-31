import { describe, expect, test } from "bun:test"
import {
	ErrNoItems,
	ErrNoSourceOrDestination,
	RandNumericId,
	RandStringId,
	Send,
	Transfer,
	TransferID,
	TransferWithID,
} from "./economy"
import { Buf, BufReader, Items, ItemsMany, ItemsOne } from "./items"
import {
	Currency,
	Group,
	LimitedAsset,
	PackageSource,
	UnlimitedAsset,
	UnlimitedSource,
	User,
} from "./types"

const user = new User("user")
const source = new UnlimitedSource(1)

const stipendTransfer = () =>
	new Transfer(
		new Send(
			null,
			new Items(undefined, new ItemsMany([[new Currency(0), 10n]]))
		),
		new Send(user, new Items())
	)

const saleTransfer = () =>
	new Transfer(
		new Send(
			source,
			new Items(new ItemsOne([new UnlimitedAsset(1)]))
		),
		new Send(user, new Items())
	)

describe("TransferID", () => {
	test("formats and reads its timestamp and id", () => {
		const id = new TransferID(1_000_000_000n, "abc")

		expect(id.String()).toBe("1000000000-abc")
		expect(id.Time().getTime()).toBe(1000)
		expect(TransferID.Deserialise(id.Serialise()).String()).toBe(
			id.String()
		)
	})

	test("rejects data shorter than the timestamp", () => {
		expect(() => TransferID.Deserialise(Buf.alloc(7))).toThrow(
			"invalid TransferID"
		)
	})
})

describe("Send", () => {
	test("rejects minting an item that can't be minted", () => {
		const send = new Send(
			null,
			new Items(new ItemsOne([new UnlimitedAsset(1)]))
		)

		expect(send.Valid()?.message).toContain("cannot be minted")
	})

	test("creator copies require their own source in the same mint", () => {
		for (const src of [new UnlimitedSource(1), new PackageSource(1)]) {
			const copy = src.Create()
			const mint = new Send(null, new Items(new ItemsOne([copy, src])))
			const transfer = new Transfer(new Send(user, new Items()), mint)
			expect(transfer.Valid()).toBeNull()
			const decoded = Transfer.Deserialise(new BufReader(transfer.Serialise()))
			expect(decoded.Valid()).toBeNull()

			const wrongKind = src instanceof PackageSource
				? new UnlimitedSource(1)
				: new PackageSource(1)
			const wrongID = src instanceof PackageSource
				? new PackageSource(2)
				: new UnlimitedSource(2)
			for (const items of [[copy], [copy, wrongKind], [copy, wrongID]]) {
				const invalid = new Send(null, new Items(new ItemsOne(items)))
				expect(invalid.Valid()?.message).toContain("cannot be minted")
			}
		}
	})

	test("rejects zero quantities", () => {
		const send = new Send(
			user,
			new Items(undefined, new ItemsMany([[new Currency(0), 0n]]))
		)

		expect(send.Valid()?.message).toContain("has zero quantity")
	})

	test("accepts a stipend mint", () => {
		expect(stipendTransfer().Send0.Valid()).toBeNull()
	})

	test("rejects owners with string IDs over 255 bytes", () => {
		const send = new Send(
			new User("x".repeat(256)),
			new Items(undefined, new ItemsMany([[new Currency(0), 1n]]))
		)

		expect(send.Valid()?.message).toContain("owner string id")
	})
})

describe("TransferWithID", () => {
	test("rejects IDs too long for the length byte", () => {
		const transfer = new TransferWithID(
			new TransferID(1n, "x".repeat(248)),
			new Transfer(new Send(null, new Items()), new Send(null, new Items()))
		)

		expect(() => transfer.Serialise()).toThrow(RangeError)
	})
})

describe("Transfer", () => {
	test("requires a source or destination", () => {
		const transfer = new Transfer(
			new Send(null, new Items()),
			new Send(null, new Items())
		)

		expect(transfer.Valid()).toBe(ErrNoSourceOrDestination)
	})

	test("requires items", () => {
		const transfer = new Transfer(
			new Send(user, new Items()),
			new Send(source, new Items())
		)

		expect(transfer.Valid()).toBe(ErrNoItems)
	})

	test("accepts a valid sale", () => {
		expect(saleTransfer().Valid()).toBeNull()
	})

	test("recognises a stipend in either direction", () => {
		expect(stipendTransfer().Stipend()).toBe(true)
		expect(stipendTransfer().Swap().Stipend()).toBe(true)
	})

	test("rejects a stipend that carries a one-per-owner item", () => {
		const transfer = stipendTransfer()
		transfer.Send0.Items.One.Add(new UnlimitedAsset(1))

		expect(transfer.Stipend()).toBe(false)
	})

	test("rejects a stipend that carries something other than currency", () => {
		const transfer = new Transfer(
			new Send(
				null,
				new Items(
					undefined,
					new ItemsMany([[new LimitedAsset(1), 1n]])
				)
			),
			new Send(user, new Items())
		)

		expect(transfer.Stipend()).toBe(false)
	})

	test("rejects a stipend whose receiver isn't a user", () => {
		const transfer = new Transfer(
			new Send(
				null,
				new Items(undefined, new ItemsMany([[new Currency(0), 1n]]))
			),
			new Send(new Group("group"), new Items())
		)

		expect(transfer.Stipend()).toBe(false)
	})

	test("recognises a sale in either direction", () => {
		expect(saleTransfer().Sale()).toBe(true)
		expect(saleTransfer().Swap().Sale()).toBe(true)
	})

	test("rejects a sale between users", () => {
		const transfer = new Transfer(
			new Send(user, new Items(new ItemsOne([new UnlimitedAsset(1)]))),
			new Send(new User("other"), new Items())
		)

		expect(transfer.Sale()).toBe(false)
	})
})

describe("TransferWithID", () => {
	test("round-trips its id and transfer", () => {
		const original = new TransferWithID(
			new TransferID(123n, "history"),
			saleTransfer()
		)
		const decoded = TransferWithID.Deserialise(
			new BufReader(new Buf(original.Serialise()))
		)

		expect(decoded.ID.String()).toBe("123-history")
		expect(decoded.Transfer.Send0.Owner?.String()).toBe(
			"unlimited-source(1)"
		)
		expect(decoded.Transfer.Send1.Owner?.String()).toBe("user(user)")
		expect(decoded.Transfer.Send0.Items.One.set.size).toBe(1)
	})
})

describe("random ids", () => {
	test("numeric ids are 9 digits", () => {
		for (let i = 0; i < 100; i++) {
			const id = RandNumericId()

			expect(id).toBeGreaterThanOrEqual(1e8)
			expect(id).toBeLessThan(1e9)
		}
	})

	test("string ids are 20 lowercase alphanumeric characters", () => {
		for (let i = 0; i < 100; i++)
			expect(RandStringId()).toMatch(/^[0-9a-z]{20}$/)
	})
})

describe("Transfer equality", () => {
	test("compares owners by type and ID, not by reference", () => {
		const read = Transfer.Deserialise(
			new BufReader(saleTransfer().Serialise())
		)

		expect(read.Equal(saleTransfer())).toBe(true)
		expect(stipendTransfer().Equal(stipendTransfer())).toBe(true)
		expect(read.Equal(stipendTransfer())).toBe(false)
	})
})
