// The legacy store uses its wire key for the entry. Named stores put the
// store name there and the entry in target. Only the global forms are aliases.
type Store = [number, "standard" | "sorted", string, string]
interface StoreRequest {
	store: Store
}
interface Read extends StoreRequest {
	keys: string[]
	operation: "get" | "getV2"
}
interface Write extends StoreRequest {
	delta: number | null
	entry: string
	expected: string | null
	operation: "set" | "increment"
	score: number | null
	serialised: string | null
}
interface Sorted extends StoreRequest {
	after: string
	ascending: boolean
	cursor: number | null
	limit: number
	maximum: number
	minimum: number
	operation: "getSortedValues"
}
export type StoreOperation = Read | Write | Sorted

export interface StoreRow {
	entry: string
	serialised: string
}
export interface ScoreRow {
	Target: string
	Value: number
}

export class InvalidStoreRequestError extends Error {
	override name = "InvalidStoreRequestError"
}

function check(condition: unknown): asserts condition {
	if (!condition)
		throw new InvalidStoreRequestError("Invalid DataStore request")
}

// URLSearchParams replaces invalid sequences with U+FFFD. Validate both the raw bytes and the percent escapes first.
export function storeFields(input: Uint8Array | string): URLSearchParams {
	try {
		const text =
			typeof input === "string"
				? input
				: new TextDecoder("utf-8", {
						fatal: true,
						ignoreBOM: true,
					}).decode(input)
		decodeURIComponent(text)
		let fields = 1
		for (const c of text) if (c === "&") check(++fields <= 310)
		return new URLSearchParams(text)
	} catch {
		throw new InvalidStoreRequestError()
	}
}

const validString = (text: string) => !/[\0\uD800-\uDFFF]/u.test(text)

// Bound recursion before parsing. Native readers also use NUL-terminated strings and doubles.
export function validateStoreValue(text: string): unknown {
	check(Buffer.byteLength(text) <= 262144)
	let depth = 0
	let quoted = false
	for (let i = 0; i < text.length; i++) {
		const c = text[i]
		if (quoted && c === "\\") i++
		else if (c === '"') quoted = !quoted
		else if (!quoted && (c === "[" || c === "{")) check(++depth <= 32)
		else if (!quoted && (c === "]" || c === "}")) depth--
	}
	const value: unknown = JSON.parse(text, (key, item: unknown) => {
		check(validString(key))
		if (typeof item === "string") check(validString(item))
		if (typeof item === "number") check(Number.isFinite(item))
		return item
	})
	check(value !== null)
	return value
}

function identifier(value: string | null): string {
	check(value && validString(value) && Buffer.byteLength(value) <= 50)
	return value
}

function integer(value: string | null): number {
	check(value && /^-?\d+$/.test(value))
	const number = Number(value)
	check(Number.isSafeInteger(number))
	return number
}

function keyFields(
	place: number,
	kind: Store[1],
	scope: string,
	key: string | null,
	target: string | null
): { store: Store; entry: string } {
	if (target === "") {
		check(kind === "standard" && (scope === "u" || scope === "universe"))
		return { entry: identifier(key), store: [place, kind, "u", ""] }
	}
	return {
		entry: identifier(target),
		store: [place, kind, scope, identifier(key)],
	}
}

function decodeCursor(token: string | null): [number | null, string] {
	if (token === null) return [null, ""]
	check(token.length <= 512 && /^[a-zA-Z0-9_-]+$/.test(token))
	const pair: unknown = JSON.parse(Buffer.from(token, "base64url").toString())
	check(
		Array.isArray(pair) &&
			pair.length === 2 &&
			typeof pair[0] === "number" &&
			Number.isSafeInteger(pair[0]) &&
			typeof pair[1] === "string"
	)
	return [pair[0], identifier(pair[1])]
}

export function parseStoreRequest(
	operation: string,
	query: URLSearchParams,
	fields: URLSearchParams
): StoreOperation {
	const place = integer(query.get("placeId"))
	check(
		place > 0 && place <= 2147483647 && query.getAll("placeId").length === 1
	)
	const kind = query.get("type")
	check(kind === "standard" || kind === "sorted")
	const scope = identifier(query.get("scope"))
	if (operation === "get") {
		check(
			scope === "universe" &&
				kind === "standard" &&
				query.get("target") === ""
		)
		const keys = query.getAll("keys").map(identifier)
		check(keys.length > 0 && keys.length <= 100)
		return { keys, operation, store: [place, kind, "u", ""] }
	}
	if (operation === "getV2") {
		const keys: string[] = []
		check(fields.size > 0 && fields.size <= 24 && fields.size % 3 === 0)
		let store: Store | undefined
		for (let index = 0; index < fields.size / 3; index++) {
			const prefix = `qkeys[${index}].`
			check(fields.get(`${prefix}scope`) === scope)
			const { store: rowStore, entry } = keyFields(
				place,
				kind,
				scope,
				fields.get(`${prefix}key`),
				fields.get(`${prefix}target`)
			)
			check(!store || store[3] === rowStore[3])
			store = rowStore
			keys.push(entry)
		}
		check(store)
		return { keys, operation, store }
	}
	if (operation === "getSortedValues") {
		check(kind === "sorted")
		const ascending = query.get("ascending")?.toLowerCase()
		check(ascending === "true" || ascending === "false")
		const size = integer(query.get("pageSize"))
		check(size > 0 && size <= 100)
		const minimum = query.has("inclusiveMinValue")
			? integer(query.get("inclusiveMinValue"))
			: Number.MIN_SAFE_INTEGER
		const maximum = query.has("inclusiveMaxValue")
			? integer(query.get("inclusiveMaxValue"))
			: Number.MAX_SAFE_INTEGER
		check(minimum <= maximum)
		const [cursor, after] = decodeCursor(query.get("exclusiveStartKey"))
		return {
			after,
			ascending: ascending === "true",
			cursor,
			limit: size + 1,
			maximum,
			minimum,
			operation,
			store: [place, kind, scope, identifier(query.get("key"))],
		}
	}
	const { store, entry } = keyFields(
		place,
		kind,
		scope,
		query.get("key"),
		query.get("target")
	)
	if (operation === "increment") {
		const delta = integer(query.get("value"))
		check(delta >= -2147483648 && delta <= 2147483647)
		return {
			delta,
			entry,
			expected: null,
			operation,
			score: null,
			serialised: null,
			store,
		}
	}
	check(operation === "set")
	const serialised = fields.get("value")
	const expected = fields.get("expectedValue")
	check(
		serialised !== null &&
			fields.getAll("value").length === 1 &&
			fields.getAll("expectedValue").length <= 1
	)
	check(
		Buffer.byteLength(serialised) <= 262144 &&
			Buffer.byteLength(expected ?? "") <= 262144
	)
	if (query.has("valueLength"))
		check(
			integer(query.get("valueLength")) === Buffer.byteLength(serialised)
		)
	if (query.has("expectedValueLength"))
		check(
			expected !== null &&
				integer(query.get("expectedValueLength")) ===
					Buffer.byteLength(expected)
		)
	const parsed = validateStoreValue(serialised)
	const score =
		typeof parsed === "number" && Number.isSafeInteger(parsed)
			? parsed
			: null
	check(kind === "standard" || score !== null)
	return { delta: null, entry, expected, operation, score, serialised, store }
}

export function readResponse(
	request: Read,
	rows: StoreRow[]
): { data: unknown } {
	if (request.operation === "get")
		return {
			data: Object.fromEntries(
				rows.map(row => [row.entry, row.serialised])
			),
		}
	const { 2: scope, 3: name } = request.store
	return {
		data: rows.map(row => ({
			Key: name || row.entry,
			Scope: scope,
			Target: name ? row.entry : "",
			Value: row.serialised,
		})),
	}
}

export function sortedResponse(
	limit: number,
	rows: ScoreRow[]
): {
	data: { Entries: ScoreRow[]; ExclusiveStartKey?: string }
} {
	if (rows.length < limit) return { data: { Entries: rows } }
	const Entries = rows.slice(0, limit - 1)
	const last = Entries.at(-1)
	check(last)
	const ExclusiveStartKey = Buffer.from(
		JSON.stringify([last.Value, last.Target])
	).toString("base64url")
	return { data: { Entries, ExclusiveStartKey } }
}
