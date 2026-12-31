import {
	Buf,
	BufReader,
	ItemIndex,
	Items,
	type Quantity,
	sameItem,
	SerialiseItem,
	SerialiseUint64,
} from "./items"
import {
	Currency,
	DeserialiseItem,
	DeserialiseOwner,
	type Item,
	IsMintable,
	IsOwner,
	IsSource,
	IsStringItem,
	type Owner,
	Package,
	PackageSource,
	UnlimitedAsset,
	UnlimitedSource,
	User,
} from "./types"

export const RandNumericId = (): number => Math.floor(Math.random() * 9e8) + 1e8

const idchars = "0123456789abcdefghijklmnopqrstuvwxyz"

export const RandStringId = (): string => {
	let result = ""
	for (let i = 0; i < 20; i++)
		result += idchars[Math.floor(Math.random() * idchars.length)]
	return result
}

export const ErrInvalidTransferID = new Error("invalid TransferID")

export class TransferID {
	constructor(
		private timestamp: bigint,
		private id: string
	) {}

	Time(): Date {
		return new Date(Number(this.timestamp / 1_000_000n))
	}
	
	String(): string {
		return `${this.timestamp}-${this.id}`
	}

	Serialise(): Buf {
		const id = new TextEncoder().encode(this.id)
		return Buf.concat([SerialiseUint64(this.timestamp), new Buf(id)])
	}

	static Deserialise(data: Buf): TransferID {
		if (data.length < 8) throw ErrInvalidTransferID
		const ts = data.readBigUInt64BE(0)
		const id = data.subarray(8).toString()
		return new TransferID(ts, id)
	}
}
const stringIDTooLong = (i: Item | null): boolean =>
	i !== null && IsStringItem(i) && Buf.byteLength(i.ID) > 255

// Send and Transfer types ported from ledger/economy.go
export class Send {
	constructor(
		public Owner: Owner | null,
		public Items: Items
	) {}

	String(): string {
		if (this.Owner === null) return `[] -> ${this.Items}`
		return `${this.Owner.String()} -> ${this.Items}`
	}

	Valid(): Error | null {
		// String IDs are length-prefixed with a single byte, so anything over 255 bytes would be truncated on write (mirrors ledger/economy.go)
		if (stringIDTooLong(this.Owner))
			return new Error("owner string id is longer than 255 bytes")

		for (const i of this.Items.One.set) {
			if (stringIDTooLong(i))
				return new Error(
					`CanOwnOne ${i.String()} has a string id longer than 255 bytes`
				)
			if (this.Owner === null && !IsMintable(i)) {
				if (
					i instanceof UnlimitedAsset &&
					this.Items.One.Has(new UnlimitedSource(i.ID))
				)
					continue
				if (
					i instanceof Package &&
					this.Items.One.Has(new PackageSource(i.ID))
				)
					continue
				return new Error(
					`CanOwnOne ${JSON.stringify(i)} cannot be minted`
				)
			}
		}

		for (const [i, qty] of this.Items.Many.map) {
			if (stringIDTooLong(i))
				return new Error(
					`CanOwnMany ${i.String()} has a string id longer than 255 bytes`
				)
			if (qty === BigInt(0))
				return new Error(`CanOwnMany ${i.String()} has zero quantity`)
			if (this.Owner === null && !IsMintable(i))
				return new Error(
					`CanOwnMany ${JSON.stringify(i)} cannot be minted`
				)
		}
		return null
	}

	Equal(other: Send): boolean {
		if (this.Owner === null || other.Owner === null) {
			if (this.Owner !== other.Owner) return false
		} else if (!sameItem(this.Owner, other.Owner)) return false
		return this.Items.Equal(other.Items)
	}

	Serialise(): Buf {
		return Buf.concat([
			// encode Owner
			SerialiseItem(this.Owner),
			// encode Items
			this.Items.Serialise(),
		])
	}

	static Deserialise(reader: BufReader): Send {
		return new Send(DeserialiseOwner(reader), Items.Deserialise(reader))
	}
}

export class Transfer {
	constructor(
		public Send0: Send,
		public Send1: Send
	) {}

	Valid(): Error | null {
		if (this.Send0.Owner === null && this.Send1.Owner === null)
			return ErrNoSourceOrDestination
		if (this.Send0.Items.IsEmpty() && this.Send1.Items.IsEmpty())
			return ErrNoItems

		const err0 = this.Send0.Valid()
		if (err0) return new Error(`invalid Send0: ${err0.message}`)
		const err1 = this.Send1.Valid()
		if (err1) return new Error(`invalid Send1: ${err1.message}`)

		return null
	}

	Swap(): Transfer {
		return new Transfer(this.Send1, this.Send0)
	}

	// A stipend has a nil owner and only currency in one direction, and a user on the other
	private stipend1(): boolean {
		if (
			this.Send0.Owner !== null ||
			this.Send1.Owner === null ||
			this.Send0.Items.IsEmpty() ||
			!this.Send1.Items.IsEmpty()
		)
			return false
		if (this.Send0.Items.One.set.size > 0) return false
		if (this.Send0.Items.Many.map.size !== 1) return false
		if (!(this.Send1.Owner instanceof User)) return false
		for (const i of this.Send0.Items.Many.map.keys())
			return i instanceof Currency

		return false
	}

	Stipend(): boolean {
		return this.stipend1() || this.Swap().stipend1()
	}

	private sale1(): boolean {
		const from = this.Send0.Owner
		if (!from) return false
		if (!IsSource(from)) return false
		return this.Send1.Owner instanceof User
	}

	Sale(): boolean {
		if (this.Send0.Items.IsEmpty() && this.Send1.Items.IsEmpty())
			return false
		return this.sale1() || this.Swap().sale1()
	}

	Equal(other: Transfer): boolean {
		return this.Send0.Equal(other.Send0) && this.Send1.Equal(other.Send1)
	}

	Serialise(): Buf {
		return Buf.concat([this.Send0.Serialise(), this.Send1.Serialise()])
	}

	static Deserialise(r: BufReader): Transfer {
		return new Transfer(Send.Deserialise(r), Send.Deserialise(r))
	}
}

export class TransferWithID {
	constructor(
		public ID: TransferID,
		public Transfer: Transfer
	) {}

	String(): string {
		return `${this.ID.String()}: ${this.Transfer.Send0.String()}, ${this.Transfer.Send1.String()}`
	}

	Serialise(): Uint8Array<ArrayBuffer> {
		const idBytes = this.ID.Serialise()
		if (idBytes.length > 255)
			throw new RangeError("transfer id cannot be longer than 255 bytes")
		const idLength = Buf.alloc(1)
		idLength.writeUInt8(idBytes.length, 0)
		return Buf.concat([idLength, idBytes, this.Transfer.Serialise()]).buf
	}

	static Deserialise(r: BufReader): TransferWithID {
		const l = r.readUint8()
		const idbuf = r.read(l)
		const tid = TransferID.Deserialise(idbuf)

		return new TransferWithID(tid, Transfer.Deserialise(r))
	}
}

export const ErrNoSourceOrDestination = new Error(
	"transfer has no source or destination"
)
export const ErrNoItems = new Error("transfer has no items")

export class OwnersOne {
	set = new Set<Owner>()

	Add(o: Owner) {
		for (const existing of this.set) if (sameItem(existing, o)) return
		this.set.add(o)
	}

	Serialise(): Buf {
		const b = []
		const lbuf = Buf.alloc(4)
		lbuf.writeUInt32BE(this.set.size, 0)
		b.push(lbuf)
		for (const o of this.set) {
			b.push(SerialiseItem(o))
		}
		return Buf.concat(b)
	}

	static Deserialise(r: BufReader): OwnersOne {
		const l = r.readUint32()
		const oo = new OwnersOne()
		const index = new ItemIndex<Owner>()
		for (let idx = 0; idx < l; idx++) {
			const i = DeserialiseItem(r)
			if (!i) throw new Error("item is not Owner: null")
			if (!IsOwner(i))
				throw new Error(`item is not Owner: ${JSON.stringify(i)}`)
			oo.set.add(index.canonical(i))
		}
		return oo
	}
}

const ownerQtyOf = (
	map: Map<Owner, Quantity>,
	o: Owner
): Quantity | undefined => {
	for (const [key, qty] of map) if (sameItem(key, o)) return qty
	return undefined
}

const setOwnerQty = (
	map: Map<Owner, Quantity>,
	o: Owner,
	qty: Quantity
): void => {
	for (const key of map.keys())
		if (sameItem(key, o)) {
			map.set(key, qty)
			return
		}
	map.set(o, qty)
}

export class OwnersMany {
	map: Map<Owner, Quantity>

	constructor(initial?: Iterable<[Owner, Quantity]>) {
		this.map = new Map()
		if (initial)
			for (const [o, qty] of initial) setOwnerQty(this.map, o, qty)
	}

	Add(o: Owner, qty: Quantity) {
		setOwnerQty(this.map, o, (ownerQtyOf(this.map, o) ?? 0n) + qty)
	}

	Serialise(): Buf {
		const b = []
		const lbuf = Buf.alloc(4)
		lbuf.writeUInt32BE(this.map.size, 0)
		b.push(lbuf)
		for (const [o, qty] of this.map) {
			b.push(SerialiseItem(o))
			b.push(SerialiseUint64(qty))
		}
		return Buf.concat(b)
	}

	static Deserialise(reader: BufReader): OwnersMany {
		const l = reader.readUint32()
		const om = new OwnersMany()
		const index = new ItemIndex<Owner>()
		for (let idx = 0; idx < l; idx++) {
			const i = DeserialiseItem(reader)
			if (!i) throw new Error("item is not Owner: null")
			if (!IsOwner(i))
				throw new Error(`item is not Owner: ${JSON.stringify(i)}`)
			const qty = reader.readUint64()
			om.map.set(index.canonical(i), qty)
		}
		return om
	}
}
