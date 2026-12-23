import {
	type CanOwnMany,
	type CanOwnOne,
	DeserialiseItem,
	IsCanOwnMany,
	IsCanOwnOne,
	IsNumericItem,
	IsStringItem,
	type Item,
	type NumericItem,
	type StringItem,
	TypeNil,
} from "./types"

const errReadOutOfRange = new Error("read out of range")

// fuck Buffer all my homies hate Buffer
export class Buf {
	constructor(public buf: Uint8Array<ArrayBuffer>) { }

	get length() {
		return this.buf.length
	}

	writeUInt8(value: number, offset: number) {
		this.buf[offset] = value
	}

	writeUInt32BE(value: number, offset: number) {
		for (let i = 0; i < 4; i++)
			this.buf[offset + i] = (value >>> (24 - i * 8)) & 0xff
	}

	writeBigUInt64BE(value: bigint, offset: number) {
		const bigValue = BigInt.asUintN(64, value)
		for (let i = 0; i < 8; i++)
			this.buf[offset + i] = Number((bigValue >> BigInt(56 - i * 8)) & 0xffn)
		
	}

	write(str: string, offset: number) {
		const encoder = new TextEncoder()
		const encoded = encoder.encode(str)
		this.buf.set(encoded, offset)
	}

	readUInt8(offset: number): number {
		const v = this.buf[offset]
		if (v === undefined) throw errReadOutOfRange
		return v
	}

	readUInt32BE(offset: number): number {
		let value = 0
		for (let i = 0; i < 4; i++){
			const v = this.buf[offset + i]
			if (v === undefined) throw errReadOutOfRange
			value = (value << 8) | v
		}
		// the shifts work on signed 32-bit values, so IDs of 2^31 and above come out negative until this
		return value >>> 0
	}

	readBigUInt64BE(offset: number): bigint {
		let value = 0n
		for (let i = 0; i < 8; i++){
			const v = this.buf[offset + i]
			if (v === undefined) throw errReadOutOfRange
			value = (value << 8n) | BigInt(v)
		}
		return value
	}

	subarray(start: number, end?: number): Buf {
		return new Buf(this.buf.subarray(start, end))
	}

	// Hey [object Object] I heard you liked [object Object] so I made you a [object Object] so you can [object Object] while you [object Function] your [object Object]
	toString(): string {
		const decoder = new TextDecoder()
		return decoder.decode(this.buf)
	}

	static concat(buffers: Buf[]): Buf {
		const totalLength = buffers.reduce((sum, b) => sum + b.length, 0)
		const result = new Uint8Array(totalLength)
		let offset = 0
		for (const b of buffers) {
			result.set(b.buf, offset)
			offset += b.length
		}
		return new Buf(result)
	}

	static from(arr: number[] | ArrayBuffer): Buf {
		return new Buf(new Uint8Array(arr))
	}

	static alloc(size: number): Buf {
		return new Buf(new Uint8Array(size))
	}

	static byteLength(str: string): number {
		return new TextEncoder().encode(str).length
	}
}

export function SerialiseUint32(n: number): Buf {
	if (!Number.isSafeInteger(n) || n < 0 || n > 0xffff_ffff)
		throw new RangeError("uint32 must be an integer between 0 and 4294967295")

	const buf = Buf.alloc(4)
	buf.writeUInt32BE(n, 0)
	return buf
}

export function SerialiseUint64(n: bigint): Buf {
	if (n < 0n || n >= 1n << 64n)
		throw new RangeError("uint64 must be between 0 and 18446744073709551615")

	const buf = Buf.alloc(8)
	buf.writeBigUInt64BE(n, 0)
	return buf
}

// Serialisation helpers for Item (mirrors ledger/items.go)
function SerialiseNumeric(i: NumericItem): Buf {
	return Buf.concat([Buf.from([i.Type]), SerialiseUint32(i.ID)])
}

function SerialiseString(i: StringItem): Buf {
	const idstr = i.ID
	const idl = Buf.byteLength(idstr)
	if (idl > 255) throw new RangeError("string item ids cannot be longer than 255 bytes")
	const id = Buf.alloc(2 + idl)
	id.writeUInt8(i.Type, 0)
	id.writeUInt8(idl, 1)
	id.write(idstr, 2)
	return id
}

export function SerialiseItem(i: Item | null): Buf {
	if (i === null) return Buf.from([TypeNil])
	if (IsNumericItem(i)) return SerialiseNumeric(i)
	if (IsStringItem(i)) return SerialiseString(i)
	throw new Error(`unknown Item type: ${i.constructor.name}`)
}

// Simple buffer reader/writer helpers used for serialisation/deserialisation
export class BufReader {
	off = 0
	constructor(private buf: Buf) {}
	read(n: number): Buf {
		if (this.off + n > this.buf.length) throw new Error("read out of range")
		const slice = this.buf.subarray(this.off, this.off + n)
		this.off += n
		return slice
	}
	readUint8(): number {
		const v = this.buf.readUInt8(this.off)
		this.off += 1
		return v
	}
	readUint32(): number {
		const v = this.buf.readUInt32BE(this.off)
		this.off += 4
		return v
	}
	readUint64(): bigint {
		const v = this.buf.readBigUInt64BE(this.off)
		this.off += 8
		return v
	}
	end(): boolean {
		return this.off >= this.buf.length
	}
}

// Items-related types (ported from ledger/items.go)
export type Quantity = bigint

/** Items are equal by type and ID, like Go struct map keys, not by reference: two separately constructed Currency(1)s are the same item. */
export const sameItem = (a: Item, b: Item): boolean =>
	a.Type === b.Type && (a as NumericItem).ID === (b as NumericItem).ID

/** Gives equal items one shared object while a collection is read, so each repeat is found without searching the whole collection. */
export class ItemIndex<T extends Item> {
	private items = new Map<string, T>()

	canonical(i: T): T {
		const key = `${i.Type}:${(i as Item as NumericItem | StringItem).ID}`
		const existing = this.items.get(key)
		if (existing) return existing
		this.items.set(key, i)
		return i
	}
}

const qtyOf = <K extends Item>(
	map: Map<K, Quantity>,
	i: K
): Quantity | undefined => {
	for (const [key, qty] of map) if (sameItem(key, i)) return qty
	return undefined
}

const setQty = <K extends Item>(map: Map<K, Quantity>, i: K, qty: Quantity): void => {
	for (const key of map.keys())
		if (sameItem(key, i)) {
			map.set(key, qty)
			return
		}
	map.set(i, qty)
}

export class ItemsOne {
	set: Set<CanOwnOne>
	constructor(initial?: Iterable<CanOwnOne>) {
		this.set = new Set()
		if (initial) for (const i of initial) this.Add(i)
	}

	Empty(): boolean {
		return this.set.size === 0
	}

	[Symbol.iterator]() {
		return this.set[Symbol.iterator]()
	}

	String(): string {
		const parts: string[] = []
		for (const coo of this.set) parts.push(coo.String())
		return `{${parts.join(", ")}}`
	}

	Equal(other: ItemsOne): boolean {
		if (this.set.size !== other.set.size) return false
		for (const coo of this.set) if (!other.Has(coo)) return false
		return true
	}

	Has(i: CanOwnOne): boolean {
		for (const existing of this.set)
			if (sameItem(existing, i)) return true
		return false
	}

	Add(i: CanOwnOne) {
		if (!this.Has(i)) this.set.add(i)
	}

	Serialise(): Buf {
		const b = []
		const lbuf = Buf.alloc(4)
		lbuf.writeUInt32BE(this.set.size, 0)
		b.push(lbuf)
		for (const i of this.set) {
			b.push(SerialiseItem(i))
		}
		return Buf.concat(b)
	}

	static Deserialise(reader: BufReader): ItemsOne {
		const l = reader.readUint32()
		const io = new ItemsOne()
		const index = new ItemIndex<CanOwnOne>()
		for (let idx = 0; idx < l; idx++) {
			const i = DeserialiseItem(reader)
			if (i === null) throw new Error("item is not CanOwnOne: null")
			if (!IsCanOwnOne(i)) throw new Error(`item is not CanOwnOne: ${JSON.stringify(i)}`)
			io.set.add(index.canonical(i))
		}
		return io
	}
}

export class ItemsMany {
	map: Map<CanOwnMany, Quantity>
	constructor(initial?: Iterable<[CanOwnMany, Quantity]>) {
		this.map = new Map()
		if (initial) for (const [i, qty] of initial) setQty(this.map, i, qty)
	}

	Empty(): boolean {
		return this.map.size === 0
	}

	[Symbol.iterator]() {
		return this.map[Symbol.iterator]()
	}

	String(): string {
		const parts: string[] = []
		for (const [com, qty] of this.map) parts.push(`${com.String()}: ${qty}`)
		return `{${parts.join(", ")}}`
	}

	Equal(other: ItemsMany): boolean {
		if (this.map.size !== other.map.size) return false
		for (const [com, qty] of this.map) {
			const otherQty = qtyOf(other.map, com)
			if (otherQty === undefined || otherQty !== qty) return false
		}
		return true
	}

	Add(i: CanOwnMany, qty: Quantity) {
		setQty(this.map, i, (qtyOf(this.map, i) ?? 0n) + qty)
	}

	Serialise(): Buf {
		const b = []
		const lbuf = Buf.alloc(4)
		lbuf.writeUInt32BE(this.map.size, 0)
		b.push(lbuf)
		for (const [i, qty] of this.map) {
			b.push(SerialiseItem(i))
			b.push(SerialiseUint64(qty))
		}
		return Buf.concat(b)
	}

	static Deserialise(reader: BufReader): ItemsMany {
		const l = reader.readUint32()
		const im = new ItemsMany()
		const index = new ItemIndex<CanOwnMany>()
		for (let idx = 0; idx < l; idx++) {
			const i = DeserialiseItem(reader)
			if (i === null) throw new Error("item is not CanOwnMany: null")
			if (!IsCanOwnMany(i)) throw new Error(`item is not CanOwnMany: ${JSON.stringify(i)}`)
			const qty = reader.readUint64()
			im.map.set(index.canonical(i), qty)
		}
		return im
	}
}

export class Items {
	One: ItemsOne
	Many: ItemsMany
	constructor(one?: ItemsOne, many?: ItemsMany) {
		this.One = one ?? new ItemsOne()
		this.Many = many ?? new ItemsMany()
	}

	String(): string {
		if (this.One.set.size === 0 && this.Many.map.size === 0)
			return "Items {}"
		let out = "Items {"
		if (this.One.set.size > 0) out += `\n\tOne ${this.One.String()}`
		if (this.Many.map.size > 0) out += `\n\tMany ${this.Many.String()}`
		out += "\n}"
		return out
	}

	Equal(other: Items): boolean {
		return this.One.Equal(other.One) && this.Many.Equal(other.Many)
	}

	IsEmpty(): boolean {
		return this.One.set.size === 0 && this.Many.map.size === 0
	}

	Serialise(): Buf {
		return Buf.concat([this.One.Serialise(), this.Many.Serialise()])
	}

	static Deserialise(reader: BufReader): Items {
		const one = ItemsOne.Deserialise(reader)
		const many = ItemsMany.Deserialise(reader)
		return new Items(one, many)
	}
}
