import { OwnersMany, OwnersOne, TransferID, TransferWithID } from "./economy"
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
	type Package,
	PackageSource,
	Place,
	type UnlimitedAsset,
	UnlimitedSource,
	type User,
} from "./types"

type Route =
	| "ownsOne"
	| "ownsMany"
	| "ownersOne"
	| "ownersMany"
	| "countOwnersOne"
	| "countSales"
	| "countOwnersMany"
	| "inventory"
	| "inventoryCopies"
	| "placeInventory"
	| "assetCreators"
	| "placeOwners"
	| "balance"
	| "prices"
	| "stipend"
	| "createStaffLimited"
	| "editLimitedChecked"
	| "resellers"
	| "trades"
	| "closeTrades"
	| "tradeInventory"
	| "tradeValues"
	| "changeTrade"
	| "buyResale"
	| "cancelResale"
	| "listCopy"
	| "limitedListings"
	| "createLimitedSource"
	| "createUnlimitedSource"
	| "createUnlimitedSourceFree"
	| "createModelSource"
	| "createPlace"
	| "createStarterPlace"
	| "createPlaceAt"
	| "createPlaceAtUnlimited"
	| "createGroup"
	| "createGroupAt"
	| "createUnlimitedSourceAt"
	| "purchase"
	| "buyUnlimitedAsset"
	| "buyLimitedAsset"
	| "createPackageSource"
	| "createPackageSourceFree"
	| "buyPackage"
	| "packageContents"
	| "limitedSources"
	| "packageItems"
	| "history"
	| "historyOwner"
	| "wardrobe"

const url = globalThis.process?.env?.ECONOMY_URL ?? "http://localhost:2009"
// read per request, not at module load: hosts that inject env after import (vite dev) still work
const key = () => globalThis.process?.env?.ECONOMY_KEY ?? ""

// Just use Promise<boolean> if no value is returned
export type ReturnValue<T> = Promise<{ ok: true; value: T } | { ok: false }>

type Fetch = typeof fetch

// Reads are answered from memory, and a page can wait for a few in turn, starting with the stipend sent on every signed-in request
const readTimeout = 2000
// Longer, as these wait for the ledger to be written to disk
const mutationTimeout = 5000

const request = (
	f: Fetch,
	route: Route,
	body: Buf,
	timeout = readTimeout
): Promise<Response> => {
	const k = key()
	return f(`${url}/${route}`, {
		method: "POST",
		body: body.buf,
		headers: k ? { Authorization: `Bearer ${k}` } : undefined,
		// covers reading the response body as well
		signal: AbortSignal.timeout(timeout),
	})
}

/** Posts to a route, resolving to the response on a 200 and null on any failure to get one. */
const post = async (
	f: Fetch,
	route: Route,
	body: Buf
): Promise<Response | null> => {
	try {
		const res = await request(f, route, body)
		return res.status === 200 ? res : null
	} catch {
		return null
	}
}

/** Posts and parses the 200 response. A malformed body is a failed call, not an exception: callers only ever see ok flags. */
const postParse = async <T>(
	f: Fetch,
	route: Route,
	body: Buf,
	parse: (res: Response) => Promise<T> | T
): ReturnValue<T> => {
	const res = await post(f, route, body)
	if (!res) return { ok: false }

	try {
		return { ok: true, value: await parse(res) }
	} catch {
		return { ok: false }
	}
}

const resReader = async (res: Response): Promise<BufReader> =>
	new BufReader(Buf.from(await res.arrayBuffer()))

/** Parses a response body holding items which are all owned one at a time. */
const parseItemsOne = async (res: Response): Promise<ItemsOne> =>
	Items.Deserialise(await resReader(res)).One

/** Parses a response body holding a single 0/1 byte. */
const parseByteBool = async (res: Response): Promise<boolean> => {
	const bytes = new Uint8Array(await res.arrayBuffer())
	if (bytes.length !== 1 || (bytes[0] !== 0 && bytes[0] !== 1))
		throw new Error("Expected a single ownership byte")
	return bytes[0] === 1
}

/** Parses a response body holding a decimal number. */
const parseNumber = async (res: Response): Promise<number> => {
	const value = +(await res.text())
	if (Number.isNaN(value))
		throw new Error(`not a number: ${JSON.stringify(value)}`)
	return value
}

/** Parses a response body holding a decimal bigint. An empty body is a failure, not zero. */
const parseBigInt = async (res: Response): Promise<bigint> => {
	const text = await res.text()
	if (text === "") throw new Error("empty numeric response")
	return BigInt(text)
}

export const ownsOne = (
	f: Fetch,
	o: Owner,
	i: CanOwnOne // foi lol
): ReturnValue<boolean> =>
	postParse(
		f,
		"ownsOne",
		Buf.concat([SerialiseItem(o), SerialiseItem(i)]),
		parseByteBool
	)

export const ownsMany = (
	f: Fetch,
	o: Owner,
	i: CanOwnMany
): ReturnValue<number> =>
	postParse(
		f,
		"ownsMany",
		Buf.concat([SerialiseItem(o), SerialiseItem(i)]),
		parseNumber
	)

export const ownersOne = (
	f: Fetch,
	i: CanOwnOne // endif
): ReturnValue<OwnersOne> =>
	postParse(f, "ownersOne", SerialiseItem(i), async res =>
		OwnersOne.Deserialise(await resReader(res))
	)

export const ownersMany = (
	f: Fetch,
	i: CanOwnMany
): ReturnValue<OwnersMany> =>
	postParse(f, "ownersMany", SerialiseItem(i), async res =>
		OwnersMany.Deserialise(await resReader(res))
	)

export const countOwnersOne = (
	f: Fetch,
	i: CanOwnOne
): ReturnValue<number> =>
	postParse(f, "countOwnersOne", SerialiseItem(i), parseNumber)

export const countSales = (
	f: Fetch,
	item: UnlimitedAsset | Package
): ReturnValue<number> =>
	postParse(f, "countSales", SerialiseItem(item), parseNumber)

export const countOwnersMany = (
	f: Fetch,
	i: CanOwnMany
): ReturnValue<number> =>
	postParse(f, "countOwnersMany", SerialiseItem(i), parseNumber)

export const inventory = (f: Fetch, o: Owner): ReturnValue<Items> =>
	postParse(f, "inventory", SerialiseItem(o), async res =>
		Items.Deserialise(await resReader(res))
	)

export const assetCreators = (
	f: Fetch,
	ids: number[]
): ReturnValue<{ [id: number]: string | undefined }> =>
	postParse(f, "assetCreators", new Buf(new TextEncoder().encode(JSON.stringify(ids))), res => res.json())

export const placeOwners = (
	f: Fetch,
	ids: number[]
): ReturnValue<{ [id: number]: string | undefined }> =>
	postParse(f, "placeOwners", new Buf(new TextEncoder().encode(JSON.stringify(ids))), res => res.json())

export const placeInventory = (
	f: Fetch,
	user: User,
	requireStarterSupport = false
): ReturnValue<{ ids: number[]; limit: number }> =>
	postParse(f, "placeInventory", SerialiseItem(user), async res => {
		if (requireStarterSupport && res.headers.get("X-Starter-Place") !== "1")
			throw new Error("Economy does not support starter places")
		const limit = Number(res.headers.get("X-Place-Limit"))
		if (!Number.isSafeInteger(limit) || limit < 1)
			throw new Error("Invalid place limit")
		const ids: number[] = []
		for (const item of Items.Deserialise(await resReader(res)).One) {
			if (!(item instanceof Place)) throw new Error("Expected a place")
			ids.push(item.ID)
		}
		return { ids, limit }
	})

export const balance = (f: Fetch, o: Owner): ReturnValue<bigint> =>
	postParse(f, "balance", SerialiseItem(o), parseBigInt)

interface UserBalance {
	balance: bigint
	nextStipendAt: number | undefined
}

export const balanceWithStipend = (f: Fetch, u: User): ReturnValue<UserBalance> =>
	postParse(f, "balance", SerialiseItem(u), async res => {
		const header = res.headers.get("X-Next-Stipend-At")
		const nextStipendAt = header && /^\d+$/.test(header) ? Number(header) : undefined
		return {
			balance: await parseBigInt(res),
			nextStipendAt: Number.isSafeInteger(nextStipendAt)
				? nextStipendAt
				: undefined,
		}
	})

// The service returns its configured prices as 6 consecutive big-endian uint64s, so clients can display exactly what will be charged.
export type Prices = {
	placePrice: bigint
	groupPrice: bigint
	limitedSourcePrice: bigint
	unlimitedSourcePrice: bigint
	packageSourcePrice: bigint
	stipendAmount: bigint
}

export const prices = (f: Fetch): ReturnValue<Prices> =>
	postParse(f, "prices", Buf.alloc(0), async res => {
		const r = await resReader(res)
		return {
			placePrice: r.readUint64(),
			groupPrice: r.readUint64(),
			limitedSourcePrice: r.readUint64(),
			unlimitedSourcePrice: r.readUint64(),
			packageSourcePrice: r.readUint64(),
			stipendAmount: r.readUint64(),
		}
	})

/** Whether the stipend was given, or was not due yet. False can mean it was given without a reply in time, which is harmless as the Economy limits how often it is given. */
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

/** Shared creation flow: a wrong item type in a 200 response is a programming error against the Economy service, so it throws instead of resolving to { ok: false } like transport failures do. */
const create = async <T extends Item>(
	f: Fetch,
	route: Route,
	body: Buf,
	ctor: new (...args: never[]) => T
): Promise<{ ok: true; value: T } | { ok: false; unknown: boolean }> => {
	let i: Item | null
	try {
		const res = await request(f, route, body, mutationTimeout)
		if (res.status !== 200)
			return { ok: false, unknown: res.status >= 500 }
		i = await resToItem(res)
	} catch {
		// The transfer may have committed before the connection closed.
		return { ok: false, unknown: true }
	}

	if (!(i instanceof ctor))
		throw new Error(`item is not ${ctor.name}: ${JSON.stringify(i)}`)

	return { ok: true, value: i }
}

/** The source is stocked with this many of the asset it creates at creation time. Must be at least 1. */
export const createLimitedSource = (
	f: Fetch,
	u: User,
	qty: Quantity
): ReturnValue<LimitedSource> =>
	create(
		f,
		"createLimitedSource",
		Buf.concat([SerialiseItem(u), SerialiseUint64(qty)]),
		LimitedSource
	)

// The Site checks which uploads qualify for free creation.
export const createUnlimitedSourceFree = (
	f: Fetch,
	u: User
): ReturnValue<UnlimitedSource> =>
	create(
		f,
		"createUnlimitedSourceFree",
		SerialiseItem(u),
		UnlimitedSource
	)

// Reuse the same transfer for every attempt to publish a Studio selection.
export const createModelSource = (
	f: Fetch,
	u: User,
	started: number,
	publicationId: string
): ReturnValue<UnlimitedSource> =>
	create(
		f,
		"createModelSource",
		Buf.concat([
			SerialiseItem(u),
			new TransferID(
				BigInt(started) * 1_000_000n,
				publicationId
			).Serialise(),
		]),
		UnlimitedSource
	)

export const createPlace = (f: Fetch, u: User): ReturnValue<Place> =>
	create(f, "createPlace", SerialiseItem(u), Place)

/** What became of a request that charges a user. "unknown" means it may still have gone through, so it must not be reported as failed or undone. */
export type Outcome = "done" | "rejected" | "unknown"

/** Sends a request that is safe to repeat, and repeats it once if the reply is lost. Only a refusal of the first attempt is definite, as a later one can't rule out an earlier attempt still being processed. */
async function settle(
	f: Fetch,
	route: Route,
	body: Buf
): Promise<{ outcome: Outcome; status?: number }> {
	let status: number | undefined
	for (let attempt = 0; attempt < 2; attempt++)
		try {
			const response = await request(f, route, body, mutationTimeout)
			status = response.status
			if (status === 204) return { outcome: "done" }
			if (status >= 400 && status < 500)
				return { outcome: attempt === 0 ? "rejected" : "unknown", status }
		} catch {
			// The transfer may have committed before the connection closed.
			status = undefined
		}
	return { outcome: "unknown", status }
}

/** Charges for an item whose ID the Site chose, so that its records can be prepared first. Only a definite refusal permits the Site to discard them. */
async function createAt(
	f: Fetch,
	route: Route,
	u: User,
	item: Group | Place | UnlimitedSource
): Promise<{ outcome: Outcome; status?: number }> {
	const result = await settle(
		f,
		route,
		Buf.concat([SerialiseItem(u), SerialiseItem(item)])
	)
	if (result.outcome !== "unknown") return result
	const owned = await ownsOne(f, u, item)
	if (!owned.ok) return { outcome: "unknown" }
	return owned.value ? { outcome: "done" } : result
}

export const createStarterPlace = async (
	f: Fetch,
	u: User,
	p: Place
): Promise<Outcome> => (await createAt(f, "createStarterPlace", u, p)).outcome

export async function createPlaceAt(
	f: Fetch,
	u: User,
	p: Place,
	unlimited = false
): Promise<"created" | "rejected" | "unknown" | "limit" | "funds"> {
	const { outcome, status } = await createAt(
		f,
		unlimited ? "createPlaceAtUnlimited" : "createPlaceAt",
		u,
		p
	)
	if (outcome === "done") return "created"
	if (status === 402) return "funds"
	return status === 409 ? "limit" : outcome
}

export const createGroupAt = async (
	f: Fetch,
	u: User,
	g: Group
): Promise<Outcome> => (await createAt(f, "createGroupAt", u, g)).outcome

export const createUnlimitedSourceAt = async (
	f: Fetch,
	u: User,
	src: UnlimitedSource
): Promise<Outcome> =>
	(await createAt(f, "createUnlimitedSourceAt", u, src)).outcome

/**
 * Buys what a source sells. A package's buyer is charged once and receives the package plus every component inside it, except those they already own.
 * @param purchaseId A lowercase UUID identifying this attempt. Buying again with the same ID, price and source never charges twice, so an unknown outcome can be retried with it.
 */
export const purchase = async (
	f: Fetch,
	u: User,
	src: LimitedSource | PackageSource | UnlimitedSource,
	priceEach: Quantity,
	purchaseId: string,
	qty: Quantity = 1n
): Promise<Outcome> =>
	(
		await settle(
			f,
			"purchase",
			Buf.concat([
				SerialiseItem(u),
				SerialiseItem(src),
				SerialiseUint64(priceEach),
				SerialiseUint64(qty),
				new Buf(new TextEncoder().encode(purchaseId)),
			])
		)
	).outcome

const serialisePackageComponents = (
	u: User,
	comps: (UnlimitedSource | PackageSource)[]
): Buf => {
	const items = comps.map(SerialiseItem)
	return Buf.concat([
		SerialiseItem(u),
		SerialiseUint32(items.length),
		...items,
	])
}

/**
 * Creates a package source holding the given component sources. Components are sent as a count followed by each serialised item, which may be an asset source or a nested package source.
 */
export const createPackageSource = (
	f: Fetch,
	u: User,
	comps: (UnlimitedSource | PackageSource)[]
): ReturnValue<PackageSource> =>
	create(
		f,
		"createPackageSource",
		serialisePackageComponents(u, comps),
		PackageSource
	)

/**
 * Creates a package source holding the given component sources without charging. The caller must have authorised a staff member, since the Economy has no permission model.
 */
export const createPackageSourceFree = (
	f: Fetch,
	u: User,
	comps: (UnlimitedSource | PackageSource)[]
): ReturnValue<PackageSource> =>
	create(
		f,
		"createPackageSourceFree",
		serialisePackageComponents(u, comps),
		PackageSource
	)

/** Returns everything a package hands to a buyer: the package itself plus every asset inside it, nested packages flattened. This replaces a packageItem relation in the database. */
export const packageContents = (
	f: Fetch,
	src: PackageSource
): ReturnValue<ItemsOne> =>
	postParse(f, "packageContents", SerialiseItem(src), parseItemsOne)

/** Returns every asset that sits inside some package. Used to keep bundle contents out of catalog and search listings. */
export const packageItems = (f: Fetch): ReturnValue<ItemsOne> =>
	postParse(
		f,
		"packageItems",
		Buf.alloc(0),
		parseItemsOne
	)

export interface ResaleOffer {
	ID: string
	Price: number
	Seller: string
	Serial: number
}

export interface ResalePage {
	Reserved: number[]
	Sale: LimitedListing
	Sold: number
	CanSell: boolean
	OpensAt: number
	Copies: { First: number; Last: number }[]
	Offers: ResaleOffer[]
}

export const inventoryCopies = (
	f: Fetch, owner: User, ids: number[]
): ReturnValue<{ [_: number]: ResalePage["Copies"] | undefined }> =>
	postParse(f, "inventoryCopies", Buf.concat([
		SerialiseItem(owner), new Buf(new TextEncoder().encode(JSON.stringify(ids)))
	]), res => res.json())

const resaleOwner = (src: LimitedSource, user: User): Buf =>
	Buf.concat([SerialiseItem(src), SerialiseItem(user)])

export const resellers = (f: Fetch, src: LimitedSource, user: User): ReturnValue<ResalePage> =>
	postParse(f, "resellers", resaleOwner(src, user), res => res.json())

export type ResaleAction =
	| { action: "listCopy"; price: number }
	| { action: "cancelResale"; listing: string }
	| { action: "buyResale"; listing: string; price: number }

export async function changeResale(
	f: Fetch,
	src: LimitedSource,
	user: User,
	serial: number,
	change: ResaleAction
): Promise<Outcome> {
	const parts = [resaleOwner(src, user), SerialiseUint64(BigInt(serial))]
	if ("price" in change) parts.push(SerialiseUint64(BigInt(change.price)))
	if ("listing" in change) parts.push(new Buf(new TextEncoder().encode(change.listing)))
	const body = Buf.concat(parts)
	if (change.action === "buyResale") return (await settle(f, change.action, body)).outcome
	try {
		const res = await request(f, change.action, body, mutationTimeout)
		if (res.status === 204) return "done"
		return res.status >= 500 ? "unknown" : "rejected"
	} catch {
		return "unknown"
	}
}

export interface TradeCopy {
	Asset: number
	Serial: number
}

export interface TradeSide {
	Copies: TradeCopy[]
	Currency: number
}

export interface Trade {
	ID: string
	CounterID?: string
	Sender: string
	Recipient: string
	Status: "pending" | "completed" | "countered" | "declined" | "expired" | "closed"
	Created: number
	Expires: number
	Give: TradeSide
	Receive: TradeSide
}

export interface TradeStock {
	Asset: number
	Copies: { First: number; Last: number }[]
	Owned?: { First: number; Last: number }[]
}

export type TradeRequest =
	| { Action: "offer"; Other: string; Give: TradeSide; Receive: TradeSide }
	| { Action: "counter"; ID: string; Give: TradeSide; Receive: TradeSide }
	| { Action: "accept" | "decline"; ID: string }

export const trades = (f: Fetch, actor: User): ReturnValue<{ Trades: Trade[]; Available: string }> =>
	postParse(f, "trades", SerialiseItem(actor), res => res.json())

export async function closeTrades(f: Fetch, user: User, through = 0): Promise<boolean> {
	const body = Buf.concat([SerialiseItem(user), SerialiseUint64(BigInt(through))])
	try {
		return (await request(f, "closeTrades", body, mutationTimeout)).status === 204
	} catch {
		return false
	}
}

export const tradeInventory = (f: Fetch, actor: User, owner: User, counter = ""): ReturnValue<TradeStock[]> =>
	postParse(f, "tradeInventory", Buf.concat([
		SerialiseItem(actor), SerialiseItem(owner), new Buf(new TextEncoder().encode(counter))
	]), res => res.json())

export const tradeValues = (
	f: Fetch, items: { ID: number; OriginalPrice: number }[]
): ReturnValue<{ ID: number; RTV: number }[]> =>
	postParse(f, "tradeValues", new Buf(new TextEncoder().encode(JSON.stringify(items))), res => res.json())

interface TradeResult {
	outcome: Outcome | "funds" | "unavailable"
	id?: string
}

export async function changeTradeWithID(
	f: Fetch, actor: User, change: TradeRequest
): Promise<TradeResult> {
	const body = Buf.concat([SerialiseItem(actor), new Buf(new TextEncoder().encode(JSON.stringify(change)))])
	try {
		const res = await request(f, "changeTrade", body, mutationTimeout)
		if (res.status === 204) return { outcome: "done", id: res.headers.get("Trade-ID") ?? undefined }
		if (res.status === 402) return { outcome: "funds" }
		if (res.status === 409) return { outcome: "unavailable" }
		return { outcome: res.status >= 500 ? "unknown" : "rejected" }
	} catch {
		return { outcome: "unknown" }
	}
}

export const changeTrade = async (
	f: Fetch, actor: User, change: TradeRequest
): Promise<TradeResult["outcome"]> => (await changeTradeWithID(f, actor, change)).outcome

export interface LimitedListing {
	BestPrice: number | null
	ID: number
	Available: boolean
	Deadline: number
	Enabled: boolean
	Remaining: number
	Revision: number
}

export const limitedListings = (f: Fetch): ReturnValue<LimitedListing[]> =>
	postParse(f, "limitedListings", Buf.alloc(0), res => res.json())

function saleBody(
	item: User | LimitedSource,
	copies: number,
	enabled: boolean,
	deadline: number,
	revision: number
): Buf {
	return Buf.concat([
		SerialiseItem(item),
		SerialiseUint64(BigInt(copies)),
		SerialiseUint32(enabled ? 1 : 0),
		SerialiseUint64(BigInt(deadline)),
		SerialiseUint64(BigInt(revision)),
	])
}

export const createStaffLimited = (
	f: Fetch,
	user: User,
	copies: number,
	enabled: boolean,
	deadline: number
): ReturnValue<LimitedSource> =>
	create(f, "createStaffLimited", saleBody(user, copies, enabled, deadline, 0), LimitedSource)

export async function editLimited(
	f: Fetch,
	source: LimitedSource,
	add: number,
	enabled: boolean,
	deadline: number,
	revision: number,
	expectedAvailable: boolean,
	editId: string
): Promise<Outcome> {
	const body = Buf.concat([
		saleBody(source, add, enabled, deadline, revision),
		SerialiseUint32(expectedAvailable ? 1 : 0),
		new Buf(new TextEncoder().encode(editId)),
	])
	const { outcome, status } = await settle(f, "editLimitedChecked", body)
	// Only a ledger refusal can release a pending update. A routing or authentication failure cannot disprove an earlier commit.
	return outcome === "rejected" && status !== 400 ? "unknown" : outcome
}

export const limitedSources = (f: Fetch): ReturnValue<ItemsOne> =>
	postParse(
		f,
		"limitedSources",
		Buf.alloc(0),
		parseItemsOne
	)

async function getHistory(
	f: Fetch,
	route: "history" | "historyOwner",
	body: Buf
): ReturnValue<TransferWithID[]> {
	return postParse(f, route, body, async res => {
		const r = await resReader(res)

		const transfers: TransferWithID[] = []
		while (!r.end()) transfers.push(TransferWithID.Deserialise(r))

		return transfers
	})
}

export const history = (
	f: Fetch,
	n: number /* the only good thing about rust */
): ReturnValue<TransferWithID[]> => {
	let body: Buf
	try {
		body = SerialiseUint32(n)
	} catch {
		return Promise.resolve({ ok: false })
	}
	return getHistory(f, "history", body)
}

export interface Wardrobe {
	Assets: number[]
	Limited: number[]
	Packages: { [id: string]: number[] }
	Bought: { [id: string]: number }
}

export const wardrobe = (f: Fetch, user: User): ReturnValue<Wardrobe> =>
	postParse(f, "wardrobe", SerialiseItem(user), async res => res.json())

export const historyOwner = (
	f: Fetch,
	n: number,
	o: Owner
): ReturnValue<TransferWithID[]> => {
	let body: Buf
	try {
		body = Buf.concat([SerialiseUint32(n), SerialiseItem(o)])
	} catch {
		return Promise.resolve({ ok: false })
	}
	return getHistory(f, "historyOwner", body)
}
