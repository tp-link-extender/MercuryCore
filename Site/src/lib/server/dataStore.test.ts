import { expect, test } from "bun:test"
import {
	parseStoreRequest,
	readResponse,
	sortedResponse,
	storeFields,
	validateStoreValue,
} from "./dataStore.ts"

const parse = (op: string, query: string, body = "") =>
	parseStoreRequest(op, new URLSearchParams(query), new URLSearchParams(body))
const named = "placeId=42&type=standard&scope=global"
const set = `${named}&key=Inventory&target=user1`
const sorted =
	"placeId=42&type=sorted&scope=global&key=Coins&pageSize=2&ascending=False"

test("2013 and 2016 global reads share storage and keep their native response shapes", () => {
	const legacy = parse(
		"get",
		"placeId=42&type=standard&scope=universe&target=&keys=one&keys=two"
	)
	const modern = parse(
		"getV2",
		"placeId=42&type=standard&scope=u",
		"&qkeys[0].scope=u&qkeys[0].target=&qkeys[0].key=one"
	)
	if (legacy.operation !== "get" || modern.operation !== "getV2")
		throw new Error("Unexpected operation")
	expect(legacy.store).toEqual(modern.store)
	expect(legacy.keys).toEqual(["one", "two"])
	const rows = [{ entry: "one", serialised: '"text"' }]
	expect(readResponse(legacy, [])).toEqual({ data: {} })
	expect(readResponse(modern, [])).toEqual({ data: [] })
	expect(readResponse(legacy, rows)).toEqual({ data: { one: '"text"' } })
	expect(readResponse(modern, rows)).toEqual({
		data: [{ Key: "one", Scope: "u", Target: "", Value: '"text"' }],
	})
})

test("named batches preserve both the store name and encoded entry keys", () => {
	const body =
		"&qkeys[0].scope=global&qkeys[0].target=user%2B1&qkeys[0].key=Inventory&qkeys[1].scope=global&qkeys[1].target=user2&qkeys[1].key=Inventory"
	const batch = parse("getV2", named, body)
	if (batch.operation !== "getV2") throw new Error("Unexpected operation")
	expect(batch.keys).toEqual(["user+1", "user2"])
	expect(batch.store).toEqual([42, "standard", "global", "Inventory"])
	expect(
		readResponse(batch, [{ entry: "user+1", serialised: "false" }])
	).toEqual({
		data: [
			{
				Key: "Inventory",
				Scope: "global",
				Target: "user+1",
				Value: "false",
			},
		],
	})
	expect(() =>
		parse("getV2", named, body.replace("Inventory", "Other"))
	).toThrow()
})

test("conditional creation, exact JSON, and numeric restrictions", () => {
	const serialised = '{ "user":"豆+%&", "gold":2 }'
	const body = new URLSearchParams({ value: serialised }).toString()
	expect(parse("set", set, body)).toMatchObject({
		expected: null,
		score: null,
		serialised,
	})
	expect(
		parse(
			"set",
			`${set}&valueLength=${Buffer.byteLength(serialised)}&expectedValueLength=0`,
			`${body}&expectedValue=`
		)
	).toMatchObject({ expected: "", serialised })
	expect(() => parse("set", `${set}&expectedValueLength=0`, body)).toThrow()
	expect(() => parse("set", set, "value=bad")).toThrow()
	expect(() => parse("set", set, "value=1&value=2")).toThrow()
	expect(() => parse("set", set, `value="${"x".repeat(262144)}"`)).toThrow()
	expect(() =>
		parse("set", set.replace("standard", "sorted"), "value=1.5")
	).toThrow()
	expect(() => parse("increment", `${set}&value=2147483648`)).toThrow()
	expect(() => parse("increment", `${set}&placeId=12&value=2`)).toThrow()
})

test("ordered pages carry the last score and key only when another page exists", () => {
	const rows = [
		{ Target: "a", Value: 8 },
		{ Target: "b+&=", Value: 8 },
		{ Target: "c", Value: 3 },
	]
	const result = sortedResponse(3, rows)
	const next = parse(
		"getSortedValues",
		`${sorted}&exclusiveStartKey=${result.data.ExclusiveStartKey}`
	)
	expect(next).toMatchObject({
		after: "b+&=",
		ascending: false,
		cursor: 8,
		limit: 3,
	})
	expect(sortedResponse(3, rows.slice(2))).toEqual({
		data: { Entries: rows.slice(2) },
	})
	expect(() =>
		parse("getSortedValues", `${sorted}&exclusiveStartKey=!`)
	).toThrow()
})

test("strict form decoding preserves valid identifiers and rejects lossy UTF-8", () => {
	for (const field of ["scope", "key", "target", "keys", "qkeys[0].target"]) {
		for (const bytes of ["%FF", "%FE", "%C3", "%xx", "%"])
			expect(() => storeFields(`${field}=${bytes}`)).toThrow()
		expect(
			storeFields(`${field}=a%2Bb+c%EF%BF%BD%E7%8C%AB`).get(field)
		).toBe("a+b c�猫")
	}
	expect(() => storeFields(new Uint8Array([255]))).toThrow()
	expect(() => storeFields("a&".repeat(320))).toThrow()
})

test("native JSON bounds apply to nested objects, keys and escaped strings", () => {
	const nested = (depth: number) =>
		`${"[".repeat(depth)}0${"]".repeat(depth)}`
	expect(() => validateStoreValue(nested(32))).not.toThrow()
	expect(() =>
		validateStoreValue(JSON.stringify('["\\'.repeat(50)))
	).not.toThrow()
	for (const value of [
		nested(33),
		'{"k":[1e500]}',
		String.raw`{"a\u0000b":2}`,
		String.raw`["\ud800"]`,
		String.raw`{"x":"\u0000"}`,
	])
		expect(() => validateStoreValue(value)).toThrow()
	expect(validateStoreValue('"🐈"')).toBe("🐈")
})
