import { OwnersMany, OwnersOne, TransferWithID } from "./economy"
import {
	Buf,
	BufReader,
	Items,
	type ItemsOne,
	type Quantity,
	SerialiseItem,
	SerialiseUint32,
	SerialiseUint64,
} from "./items"
import {
	type CanOwnMany,
	type CanOwnOne,
	DeserialiseItem,
	Group,
	type Item,
	LimitedSource,
	type Owner,
	PackageSource,
	Place,
	UnlimitedSource,
	type User,
} from "./types"

type Route =
	| "ownsOne"
	| "ownsMany"
	| "ownersOne"
	| "ownersMany"
	| "countOwnersOne"
	| "countOwnersMany"
	| "inventory"
	| "balance"
	| "prices"
	| "stipend"
	| "createLimitedSource"
	| "createUnlimitedSource"
	| "createUnlimitedSourceFree"
	| "createPlace"
	| "createGroup"
	| "buyUnlimitedAsset"
	| "buyLimitedAsset"
	| "createPackageSource"
	| "createPackageSourceFree"
	| "buyPackage"
	| "packageContents"
	| "packageItems"
	| "history"
	| "historyOwner"

const url = globalThis.process?.env?.ECONOMY_URL ?? "http://localhost:2009"
const key = globalThis.process?.env?.ECONOMY_KEY ?? ""

// Just use Promise<boolean> if no value is returned
export type ReturnValue<T> = Promise<{ ok: true; value: T } | { ok: false }>

type Fetch = typeof fetch

const request = (f: Fetch, route: Route, body: Buf): Promise<Response> =>
	f(`${url}/${route}`, {
		method: "POST",
		body: body.buf,
		headers: key ? { Authorization: `Bearer ${key}` } : undefined,
	})

export async function ownsOne(
	f: Fetch,
	o: Owner,
	i: CanOwnOne // foi lol
): ReturnValue<boolean> {
	let res: Response
	try {
		res = await request(
			f,
			"ownsOne",
			Buf.concat([SerialiseItem(o), SerialiseItem(i)])
		)
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false } // it won't be another 2xx status code

	const buf = await res.arrayBuffer()
	return { ok: true, value: new DataView(buf).getUint8(0) === 1 }
}

export async function ownsMany(
	f: Fetch,
	o: Owner,
	i: CanOwnMany
): ReturnValue<number> {
	let res: Response
	try {
		res = await request(
			f,
			"ownsMany",
			Buf.concat([SerialiseItem(o), SerialiseItem(i)])
		)
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const text = await res.text()
	return { ok: true, value: +text }
}

const resReader = async (res: Response): Promise<BufReader> =>
	new BufReader(Buf.from(await res.arrayBuffer()))

export async function ownersOne(
	f: Fetch,
	i: CanOwnOne // endif
): ReturnValue<OwnersOne> {
	let res: Response
	try {
		res = await request(f, "ownersOne", SerialiseItem(i))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	return { ok: true, value: OwnersOne.Deserialise(await resReader(res)) }
}

export async function ownersMany(
	f: Fetch,
	i: CanOwnMany
): ReturnValue<OwnersMany> {
	let res: Response
	try {
		res = await request(f, "ownersMany", SerialiseItem(i))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	return { ok: true, value: OwnersMany.Deserialise(await resReader(res)) }
}

export async function countOwnersOne(
	f: Fetch,
	i: CanOwnOne
): ReturnValue<number> {
	let res: Response
	try {
		res = await request(f, "countOwnersOne", SerialiseItem(i))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const text = await res.text()
	return { ok: true, value: +text }
}

export async function countOwnersMany(
	f: Fetch,
	i: CanOwnMany
): ReturnValue<number> {
	let res: Response
	try {
		res = await request(f, "countOwnersMany", SerialiseItem(i))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const text = await res.text()
	return { ok: true, value: +text }
}

export async function inventory(f: Fetch, o: Owner): ReturnValue<Items> {
	let res: Response
	try {
		res = await request(f, "inventory", SerialiseItem(o))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	return { ok: true, value: Items.Deserialise(await resReader(res)) }
}

export async function balance(f: Fetch, o: Owner): ReturnValue<bigint> {
	let res: Response
	try {
		res = await request(f, "balance", SerialiseItem(o))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const text = await res.text()
	return { ok: true, value: BigInt(text) }
}

// The service returns its configured prices as 6 consecutive big-endian uint64s, so clients can display exactly what will be charged.
export type Prices = {
	placePrice: bigint
	groupPrice: bigint
	limitedSourcePrice: bigint
	unlimitedSourcePrice: bigint
	packageSourcePrice: bigint
	stipendAmount: bigint
}

export async function prices(f: Fetch): ReturnValue<Prices> {
	let res: Response
	try {
		res = await request(f, "prices", Buf.from(new ArrayBuffer(0)))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const r = new BufReader(Buf.from(await res.arrayBuffer()))
	return {
		ok: true,
		value: {
			placePrice: r.readUint64(),
			groupPrice: r.readUint64(),
			limitedSourcePrice: r.readUint64(),
			unlimitedSourcePrice: r.readUint64(),
			packageSourcePrice: r.readUint64(),
			stipendAmount: r.readUint64(),
		},
	}
}

export async function stipend(f: Fetch, o: Owner): Promise<boolean> {
	let res: Response
	try {
		res = await request(f, "stipend", SerialiseItem(o))
	} catch {
		return false
	}

	return res.status === 204 || res.status === 429
}

const resToItem = async (res: Response): Promise<Item | null> =>
	DeserialiseItem(await resReader(res))

/** The source is stocked with this many of the asset it creates at creation time. Must be at least 1. */
export async function createLimitedSource(
	f: Fetch,
	u: User,
	qty: Quantity
): ReturnValue<LimitedSource> {
	let res: Response
	try {
		res = await request(
			f,
			"createLimitedSource",
			Buf.concat([SerialiseItem(u), SerialiseUint64(qty)])
		)
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const i = await resToItem(res)
	if (!(i instanceof LimitedSource))
		throw new Error(`item is not LimitedSource: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

export async function createUnlimitedSource(
	f: Fetch,
	u: User
): ReturnValue<UnlimitedSource> {
	let res: Response
	try {
		res = await request(f, "createUnlimitedSource", SerialiseItem(u))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const i = await resToItem(res)
	if (!(i instanceof UnlimitedSource))
		throw new Error(`item is not UnlimitedSource: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

// Creates an unlimited source without charging. The caller must have authorised a staff member, since the Economy has no permission model.
export async function createUnlimitedSourceFree(
	f: Fetch,
	u: User
): ReturnValue<UnlimitedSource> {
	let res: Response
	try {
		res = await request(f, "createUnlimitedSourceFree", SerialiseItem(u))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const i = await resToItem(res)
	if (!(i instanceof UnlimitedSource))
		throw new Error(`item is not UnlimitedSource: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

export async function createPlace(f: Fetch, u: User): ReturnValue<Place> {
	let res: Response
	try {
		res = await request(f, "createPlace", SerialiseItem(u))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const i = await resToItem(res)
	if (!(i instanceof Place))
		throw new Error(`item is not Place: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

export async function createGroup(f: Fetch, u: User): ReturnValue<Group> {
	let res: Response
	try {
		res = await request(f, "createGroup", SerialiseItem(u))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const i = await resToItem(res)
	if (!(i instanceof Group))
		throw new Error(`item is not Group: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

const serialisePackageComponents = (
	u: User,
	comps: (UnlimitedSource | PackageSource)[]
): Buf => {
	const count = Buf.alloc(4)
	count.writeUInt32BE(comps.length, 0)

	const parts: Buf[] = [SerialiseItem(u), count]
	for (const component of comps) parts.push(SerialiseItem(component))

	return Buf.concat(parts)
}

/**
 * Creates a package source holding the given component sources. Components are sent as a count followed by each serialised item, which may be an asset source or a nested package source.
 */
export async function createPackageSource(
	f: Fetch,
	u: User,
	comps: (UnlimitedSource | PackageSource)[]
): ReturnValue<PackageSource> {
	let res: Response
	try {
		res = await request(
			f,
			"createPackageSource",
			serialisePackageComponents(u, comps)
		)
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const i = await resToItem(res)
	if (!(i instanceof PackageSource))
		throw new Error(`item is not PackageSource: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

/**
 * Creates a package source holding the given component sources without charging. The caller must have authorised a staff member, since the Economy has no permission model.
 */
export async function createPackageSourceFree(
	f: Fetch,
	u: User,
	comps: (UnlimitedSource | PackageSource)[]
): ReturnValue<PackageSource> {
	let res: Response
	try {
		res = await request(
			f,
			"createPackageSourceFree",
			serialisePackageComponents(u, comps)
		)
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const i = await resToItem(res)
	if (!(i instanceof PackageSource))
		throw new Error(`item is not PackageSource: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

/**
 * Buys the package: the buyer is charged once and receives the package plus every component inside it. Components the buyer already owns are skipped rather than failing the purchase.
 */
export const buyPackage = (
	f: Fetch,
	u: User,
	src: PackageSource,
	price: Quantity
): Promise<boolean> =>
	request(
		f,
		"buyPackage",
		Buf.concat([
			SerialiseItem(u),
			SerialiseItem(src),
			SerialiseUint64(price),
		])
	).then(res => res.status === 204)

/**
 * Returns everything a package hands to a buyer: the package itself plus every asset inside
 * it, nested packages flattened. This replaces a packageItem relation in the database.
 */
export async function packageContents(
	f: Fetch,
	src: PackageSource
): ReturnValue<ItemsOne> {
	let res: Response
	try {
		res = await request(f, "packageContents", SerialiseItem(src))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	return { ok: true, value: Items.Deserialise(await resReader(res)).One }
}

/**
 * Returns every asset that sits inside some package. Used to keep bundle contents out of
 * catalog and search listings.
 */
export async function packageItems(f: Fetch): ReturnValue<ItemsOne> {
	let res: Response
	try {
		res = await request(f, "packageItems", Buf.from(new ArrayBuffer(0)))
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	return { ok: true, value: Items.Deserialise(await resReader(res)).One }
}

export const buyUnlimitedAsset = (
	f: Fetch,
	u: User,
	src: UnlimitedSource,
	price: Quantity
): Promise<boolean> =>
	request(
		f,
		"buyUnlimitedAsset",
		Buf.concat([
			SerialiseItem(u),
			SerialiseItem(src),
			SerialiseUint64(price),
		])
	).then(res => res.status === 204)

export const buyLimitedAsset = (
	f: Fetch,
	u: User,
	src: LimitedSource,
	priceEach: Quantity,
	qty: Quantity
): Promise<boolean> =>
	request(
		f,
		"buyLimitedAsset",
		Buf.concat([
			SerialiseItem(u),
			SerialiseItem(src),
			SerialiseUint64(priceEach),
			SerialiseUint64(qty),
		])
	).then(res => res.status === 204)

async function getHistory(
	f: Fetch,
	route: "history" | "historyOwner",
	body: Buf
): ReturnValue<TransferWithID[]> {
	let res: Response
	try {
		res = await request(f, route, body)
	} catch {
		return { ok: false }
	}
	if (res.status !== 200) return { ok: false }

	const buf = Buf.from(await res.arrayBuffer())
	const r = new BufReader(buf)

	const transfers: TransferWithID[] = []

	while (!r.end()) {
		const t = TransferWithID.Deserialise(r)
		if (t === null) break
		transfers.push(t)
	}

	return { ok: true, value: transfers }
}

export const history = (
	f: Fetch,
	n: number /* the only good thing about rust */
): ReturnValue<TransferWithID[]> => getHistory(f, "history", SerialiseUint32(n))

export const historyOwner = (f: Fetch, n: number, o: Owner) =>
	getHistory(
		f,
		"historyOwner",
		Buf.concat([SerialiseUint32(n), SerialiseItem(o)])
	)
