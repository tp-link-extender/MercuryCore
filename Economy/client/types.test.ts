import { describe, expect, test } from "bun:test"
import {
	BufReader,
	SerialiseItem,
	SerialiseUint32,
	SerialiseUint64,
} from "./items"
import { DeserialiseItem, itemKinds, User } from "./types"

// Every kind the ledger defines must round-trip through the wire format. The hand-written DeserialiseItem switch is the part that can fall behind the generated classes, so this catches a kind it doesn't handle.
describe("item kinds", () => {
	for (const kind of itemKinds) {
		test(`${kind.name} writes its Type byte and reads back`, () => {
			const bytes = SerialiseItem(kind.sample)
			expect(bytes.buf[0]).toBe(kind.type)

			const decoded = DeserialiseItem(new BufReader(bytes))
			expect(decoded).toBeInstanceOf(kind.sample.constructor)
			expect(decoded).toStrictEqual(kind.sample)
		})
	}
})

describe("wire bounds", () => {
	test("uint64 rejects values outside the wire range", () => {
		expect(() => SerialiseUint64(-1n)).toThrow()
		expect(() => SerialiseUint64(1n << 64n)).toThrow()
		expect(SerialiseUint64(0n).length).toBe(8)
		expect(SerialiseUint64((1n << 64n) - 1n).length).toBe(8)
	})

	test("uint32 rejects values outside the wire range", () => {
		expect(() => SerialiseUint32(-1)).toThrow()
		expect(() => SerialiseUint32(2 ** 32)).toThrow()
		expect(() => SerialiseUint32(1.5)).toThrow()
		expect(SerialiseUint32(0).length).toBe(4)
		expect(SerialiseUint32(0xffff_ffff).length).toBe(4)
	})

	test("string item ids longer than the length prefix are rejected", () => {
		expect(() => SerialiseItem(new User("x".repeat(256)))).toThrow()
		expect(SerialiseItem(new User("x".repeat(255))).length).toBe(257)
	})
})
