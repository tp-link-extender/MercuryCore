import { describe, expect, test } from "bun:test"
import {
	assetCreators,
	balance,
	balanceWithStipend,
	changeResale,
	changeTrade,
	changeTradeWithID,
	closeTrades,
	tradeInventory,
	tradeValues,
	trades,
	resellers,
	countOwnersMany,
	countSales,
	createPackageSource,
	createGroupAt,
	createPlaceAt,
	createStarterPlace,
	createUnlimitedSourceAt,
	createUnlimitedSourceFree,
	editLimited,
	history,
	ownsOne,
	packageItems,
	placeInventory,
	placeOwners,
	prices,
	purchase,
	stipend,
	wardrobe,
} from "./api"
import { Send, Transfer, TransferID, TransferWithID } from "./economy"
import { Buf, BufReader, Items, ItemsOne, SerialiseItem, SerialiseUint64 } from "./items"
import {
	Currency,
	DeserialiseItem,
	Group,
	LimitedSource,
	PackageSource,
	Place,
	UnlimitedAsset,
	UnlimitedSource,
	User,
} from "./types"

interface Call {
	body: Uint8Array
	init: RequestInit | undefined
	route: string
}

const stub = (respond: (call: Call) => Response | Promise<Response>) => {
	const calls: Call[] = []

	const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url =
			typeof input === "string"
				? input
				: input instanceof URL
					? input.href
					: input.url
		const body =
			init?.body instanceof Uint8Array
				? init.body
				: new Uint8Array()
		const call = {
			body,
			init,
			route: url.split("/").at(-1) ?? "",
		}

		calls.push(call)

		return respond(call)
	}) as unknown as typeof fetch

	return { calls, fetchFn }
}

test("RTV sends the original Catalog prices and preserves zero values", async () => {
	const values = [{ ID: 10, RTV: 0 }, { ID: 11, RTV: 145 }]
	const { fetchFn, calls } = stub(() => Response.json(values))
	const items = [{ ID: 10, OriginalPrice: 0 }, { ID: 11, OriginalPrice: 100 }]
	const result = await tradeValues(fetchFn, items)
	expect(calls[0].route).toBe("tradeValues")
	expect(JSON.parse(new TextDecoder().decode(calls[0].body))).toEqual(items)
	expect(result.ok && result.value).toEqual(values)
})

const itemOf = (body: Uint8Array) =>
	DeserialiseItem(new BufReader(new Buf(body)))

test("wardrobe loads inventory, package contents and purchase dates together", async () => {
	const data = { Assets: [1, 2], Limited: [3], Packages: { 1: [2] }, Bought: { 1: 12345 } }
	const { calls, fetchFn } = stub(() => Response.json(data))
	const result = await wardrobe(fetchFn, new User("buyer"))
	expect(calls).toHaveLength(1)
	expect(calls[0]?.route).toBe("wardrobe")
	expect(itemOf(calls[0]!.body)?.String()).toBe("user(buyer)")
	expect(result.ok && result.value).toEqual(data)
})

const transfer = (id: string) =>
	new TransferWithID(
		new TransferID(BigInt(id.length), id),
		new Transfer(
			new Send(new UnlimitedSource(1), new Items()),
			new Send(new User("user"), new Items())
		)
	)

describe("request helpers", () => {
	test("posts to the named route with the serialised body", async () => {
		const { calls, fetchFn } = stub(() => new Response("10"))

		await balance(fetchFn, new User("user"))

		expect(calls).toHaveLength(1)
		expect(calls[0]?.route).toBe("balance")
		expect(calls[0]?.init?.method).toBe("POST")
		expect(itemOf(calls[0]!.body)?.String()).toBe("user(user)")
	})
})

for (const [route, lookup] of [
	["placeOwners", placeOwners],
	["assetCreators", assetCreators],
] as const)
	test(`looks up ${route} in one request`, async () => {
		const owners = { 123456780: "alice", 123456781: "bob" }
		const { fetchFn, calls } = stub(() => Response.json(owners))
		const ids = [123456780, 123456781, 123456789]
		expect(await lookup(fetchFn, ids)).toEqual({ ok: true, value: owners })
		expect(calls).toHaveLength(1)
		expect(calls[0]?.route).toBe(route)
		expect(JSON.parse(new TextDecoder().decode(calls[0]?.body))).toEqual(ids)
	})

describe("createPlaceAt", () => {
	const user = new User("creator")
	const place = new Place(123456789)

	test("reads the place IDs and limit from Economy", async () => {
		const items = new Items(new ItemsOne([place]))
		const { fetchFn } = stub(() =>
			new Response(items.Serialise().buf, {
				headers: { "X-Place-Limit": "7" },
			})
		)
		expect(await placeInventory(fetchFn, user)).toEqual({
			ok: true,
			value: { ids: [place.ID], limit: 7 },
		})
		expect(await placeInventory(fetchFn, user, true)).toEqual({ ok: false })
	})

	for (const [ownership, outcome] of [
		[0, "limit"],
		[1, "created"],
		[2, "unknown"],
		[null, "unknown"],
	] as const)
		test(`reconciles a retried limit response with ownership ${ownership} as ${outcome}`, async () => {
			let attempts = 0
			const { fetchFn } = stub(({ route }) => {
				if (++attempts === 1) throw new Error("connection lost")
				if (route === "createPlaceAt")
					return new Response(null, { status: 409 })
				return ownership === null
					? new Response(null, { status: 503 })
					: new Response(Uint8Array.of(ownership))
			})
			expect(await createPlaceAt(fetchFn, user, place)).toBe(outcome)
		})

	test("retries a lost response with the same user and place", async () => {
		let attempts = 0
		const { calls, fetchFn } = stub(() => {
			if (++attempts === 1) throw new Error("connection lost")
			return new Response(null, { status: 204 })
		})
		expect(await createPlaceAt(fetchFn, user, place)).toBe("created")
		expect(calls).toHaveLength(2)
		expect(calls[0]?.body).toEqual(calls[1]?.body)
		expect(calls[0]?.route).toBe("createPlaceAt")
	})

	test("only a definite rejection permits cleanup", async () => {
		const insufficient = stub(() => new Response(null, { status: 402 }))
		expect(await createPlaceAt(insufficient.fetchFn, user, place)).toBe("funds")
		const refusal = stub(() => new Response(null, { status: 400 }))
		expect(await createPlaceAt(refusal.fetchFn, user, place)).toBe("rejected")
		expect(refusal.calls).toHaveLength(1)
		const outage = stub(() => new Response(null, { status: 503 }))
		expect(await createPlaceAt(outage.fetchFn, user, place)).toBe("unknown")
		expect(outage.calls.at(-1)?.route).toBe("ownsOne")
	})

	test("uses the starter grant route without falling back to a purchase", async () => {
		const { calls, fetchFn } = stub(() => new Response(null, { status: 409 }))
		expect(await createStarterPlace(fetchFn, user, place)).toBe("rejected")
		expect(calls.map(call => call.route)).toEqual(["createStarterPlace"])
	})

	test("reports the limit and uses the administrator route for unlimited creation", async () => {
		const { calls, fetchFn } = stub(call =>
			new Response(null, {
				status: call.route === "createPlaceAtUnlimited" ? 204 : 409,
			})
		)
		expect(await createPlaceAt(fetchFn, user, place)).toBe("limit")
		expect(await createPlaceAt(fetchFn, user, place, true)).toBe("created")
		expect(calls.map(call => call.route)).toEqual([
			"createPlaceAt",
			"createPlaceAtUnlimited",
		])
	})
})

describe("balance", () => {
	test("reads the balance as a bigint", async () => {
		const { fetchFn } = stub(() => new Response("18446744073709551615"))

		expect(await balance(fetchFn, new User("user"))).toEqual({
			ok: true,
			value: 18446744073709551615n,
		})
	})

	test("fails when the service returns an error status", async () => {
		const { fetchFn } = stub(() => new Response("", { status: 500 }))

		expect(await balance(fetchFn, new User("user"))).toEqual({ ok: false })
	})

	test("fails when the request can't be sent", async () => {
		const { fetchFn } = stub(() => {
			throw new Error("connection refused")
		})

		expect(await balance(fetchFn, new User("user"))).toEqual({ ok: false })
	})
})

describe("balanceWithStipend", () => {
	test("preserves zero as an immediately due stipend and a valid balance", async () => {
		const { fetchFn } = stub(() => new Response("0", {
			headers: { "X-Next-Stipend-At": "0" },
		}))
		expect(await balanceWithStipend(fetchFn, new User("user"))).toEqual({
			ok: true,
			value: { balance: 0n, nextStipendAt: 0 },
		})
	})

	test("ignores invalid timestamps without losing balance precision", async () => {
		for (const header of ["", "invalid", "-1", "1.5", "1e3", "0x10", "9007199254740992"]) {
			const { fetchFn } = stub(() => new Response("18446744073709551615", {
				headers: { "X-Next-Stipend-At": header },
			}))
			expect(await balanceWithStipend(fetchFn, new User("user"))).toEqual({
				ok: true,
				value: { balance: 18446744073709551615n, nextStipendAt: undefined },
			})
		}
	})

	test("reports a failed lookup instead of a zero balance", async () => {
		const { fetchFn } = stub(() => new Response("", { status: 503 }))
		expect(await balanceWithStipend(fetchFn, new User("user"))).toEqual({ ok: false })
	})

	test("reads the balance and next stipend time without changing the balance response", async () => {
		const { fetchFn } = stub(() => new Response("20", {
			headers: { "X-Next-Stipend-At": "1797588000000" },
		}))
		expect(await balanceWithStipend(fetchFn, new User("user"))).toEqual({
			ok: true,
			value: { balance: 20n, nextStipendAt: 1797588000000 },
		})
		expect(await balance(fetchFn, new User("user"))).toEqual({ ok: true, value: 20n })
	})

	test("preserves the balance when the next stipend header is unavailable", async () => {
		const { fetchFn } = stub(() => new Response("20"))
		expect(await balanceWithStipend(fetchFn, new User("user"))).toEqual({
			ok: true,
			value: { balance: 20n, nextStipendAt: undefined },
		})
	})
})

describe("ownsOne", () => {
	test("reads a true byte", async () => {
		const { fetchFn } = stub(
			() => new Response(Uint8Array.from([1]))
		)

		expect(await ownsOne(fetchFn, new User("user"), new UnlimitedAsset(1)))
			.toEqual({ ok: true, value: true })
	})

	test("reads a false byte", async () => {
		const { fetchFn } = stub(
			() => new Response(Uint8Array.from([0]))
		)

		expect(await ownsOne(fetchFn, new User("user"), new UnlimitedAsset(1)))
			.toEqual({ ok: true, value: false })
	})
})

test("Catalog sales use the item and exclude creator grants", async () => {
	for (const source of [new UnlimitedSource(1), new PackageSource(2)]) {
		const item = source.Create()
		const { fetchFn, calls } = stub(() => new Response("0"))
		expect(await countSales(fetchFn, item)).toEqual({ ok: true, value: 0 })
		expect(calls[0]?.route).toBe("countSales")
		expect(calls[0]?.body).toEqual(SerialiseItem(item).buf)
	}
})

describe("countOwnersMany", () => {
	test("reads a numeric count", async () => {
		const { fetchFn } = stub(() => new Response("3"))

		expect(await countOwnersMany(fetchFn, new Currency(0))).toEqual({
			ok: true,
			value: 3,
		})
	})
})

describe("prices", () => {
	test("reads all six prices", async () => {
		const bytes = Buf.alloc(48)

		for (let i = 0; i < 6; i++)
			bytes.writeBigUInt64BE(BigInt(i + 1), i * 8)

		const { fetchFn } = stub(() => new Response(bytes.buf))

		expect(await prices(fetchFn)).toEqual({
			ok: true,
			value: {
				groupPrice: 2n,
				limitedSourcePrice: 3n,
				packageSourcePrice: 5n,
				placePrice: 1n,
				stipendAmount: 6n,
				unlimitedSourcePrice: 4n,
			},
		})
	})
})

describe("stipend", () => {
	test("treats 204 and 429 as handled", async () => {
		expect(
			await stipend(
				stub(() => new Response(null, { status: 204 })).fetchFn,
				new User("user")
			)
		).toBe(true)
		expect(
			await stipend(
				stub(() => new Response(null, { status: 429 })).fetchFn,
				new User("user")
			)
		).toBe(true)
	})

	test("treats other statuses as failures", async () => {
		expect(
			await stipend(
				stub(() => new Response(null, { status: 400 })).fetchFn,
				new User("user")
			)
		).toBe(false)
	})
})

describe("createUnlimitedSourceFree", () => {
	test("reads the created source", async () => {
		const { fetchFn } = stub(
			() => new Response(SerialiseItem(new UnlimitedSource(7)).buf)
		)

		expect(await createUnlimitedSourceFree(fetchFn, new User("user"))).toEqual(
			{
				ok: true,
				value: new UnlimitedSource(7),
			}
		)
	})

	test("rejects a response with the wrong item type", async () => {
		const { fetchFn } = stub(
			() => new Response(SerialiseItem(new User("user")).buf)
		)

		await expect(
			createUnlimitedSourceFree(fetchFn, new User("user"))
		).rejects.toThrow("item is not UnlimitedSource")
	})
})

describe("createPackageSource", () => {
	test("serialises the component count and each source", async () => {
		const user = new User("user")
		const components = [new UnlimitedSource(7), new PackageSource(8)]
		const { calls, fetchFn } = stub(
			() => new Response(SerialiseItem(new PackageSource(9)).buf)
		)

		const result = await createPackageSource(fetchFn, user, components)
		const count = Buf.alloc(4)
		count.writeUInt32BE(components.length, 0)
		const expected = Buf.concat([
			SerialiseItem(user),
			count,
			...components.map(component => SerialiseItem(component)),
		])

		expect(result).toEqual({ ok: true, value: new PackageSource(9) })
		expect(calls[0]?.route).toBe("createPackageSource")
		expect(calls.map(call => [...call.body])).toEqual([[...expected.buf]])
	})
})

describe("packageItems", () => {
	test("reads every package item", async () => {
		const items = new Items(
			new ItemsOne([new UnlimitedAsset(1), new UnlimitedAsset(2)])
		)
		const { fetchFn } = stub(() => new Response(items.Serialise().buf))

		const result = await packageItems(fetchFn)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect([...result.value.set].map(i => i.String()).sort()).toEqual([
			"unlimited-asset(1)",
			"unlimited-asset(2)",
		])
	})
})

describe("history", () => {
	test("reads consecutive transfers", async () => {
		const first = transfer("first")
		const second = transfer("second")
		const body = Buf.concat([
			new Buf(first.Serialise()),
			new Buf(second.Serialise()),
		])
		const { fetchFn } = stub(() => new Response(body.buf))

		const result = await history(fetchFn, 2)

		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.value.map(t => t.ID.String())).toEqual([
			"5-first",
			"6-second",
		])
	})
})

describe("purchase", () => {
	const user = new User("buyer")
	const source = new LimitedSource(7)
	const id = "0b0f1d5e-3c57-4b0e-9d0c-6f6f0a4f7a11"
	const reply = (status: number) => () => new Response(null, { status })
	const lost = () => {
		throw new Error("connection closed")
	}

	for (const [name, replies, outcome] of [
		["success", [reply(204)], "done"],
		["a refusal", [reply(400)], "rejected"],
		["a lost reply that is acknowledged again", [lost, reply(204)], "done"],
		["a server error that is acknowledged again", [reply(502), reply(204)], "done"],
		["two lost replies", [lost, lost], "unknown"],
		["a refusal after a lost reply", [lost, reply(400)], "unknown"],
	] as const)
		test(`reports ${name} as ${outcome}`, async () => {
			const { calls, fetchFn } = stub(() => replies[calls.length - 1]!())

			expect(await purchase(fetchFn, user, source, 10n, id)).toBe(outcome)
			expect(calls).toHaveLength(replies.length)
			for (const { body, route } of calls) {
				expect(route).toBe("purchase")
				expect(body).toEqual(calls[0]!.body)
			}
			expect(new TextDecoder().decode(calls[0]!.body.slice(-36))).toBe(id)
		})
})

test("unverifiable legacy edits keep pending updates while a rejected edit releases them", async () => {
	for (const [status, outcome] of [[409, "unknown"], [400, "rejected"]] as const) {
		const { fetchFn } = stub(() => new Response(null, { status }))
		const id = "00000000-0000-4000-8000-000000000001"
		expect(await editLimited(fetchFn, new LimitedSource(42), 0, true, 0, 1, false, id)).toBe(outcome)
	}
})

describe("reselling a Limited", () => {
	const source = new LimitedSource(42)
	const user = new User("seller")
	const listing = "abcdefghijklmnopqrst"

	test("sends the seller, source, copy and price, and cancels by listing ID", async () => {
		const { calls, fetchFn } = stub(() => new Response(null, { status: 204 }))
		expect(await changeResale(fetchFn, source, user, 7, { action: "listCopy", price: 15 })).toBe("done")
		expect(await changeResale(fetchFn, source, user, 7, { action: "cancelResale", listing })).toBe("done")
		expect(calls.map(c => c.route)).toEqual(["listCopy", "cancelResale"])
		const reader = new BufReader(new Buf(Uint8Array.from(calls[0].body)))
		expect(DeserialiseItem(reader)).toEqual(source)
		expect(DeserialiseItem(reader)).toEqual(user)
		expect(reader.readUint64()).toBe(7n)
		expect(reader.readUint64()).toBe(15n)
		expect(new TextDecoder().decode(calls[1].body.slice(-20))).toBe(listing)
	})

	test("retries a lost purchase response with the same listing and confirmed price", async () => {
		let first = true
		const { calls, fetchFn } = stub(() => {
			if (first) {
				first = false
				throw new Error("lost response")
			}
			return new Response(null, { status: 204 })
		})
		expect(await changeResale(fetchFn, source, user, 1, { action: "buyResale", listing, price: 8 })).toBe("done")
		expect(calls.map(c => c.route)).toEqual(["buyResale", "buyResale"])
		expect(calls[1].body).toEqual(calls[0].body)
	})

	test("returns the seller's copy ranges and listings", async () => {
		const page = { Copies: [{ First: 1, Last: 2 }], Offers: [], CanSell: true }
		const { fetchFn } = stub(() => Response.json(page))
		expect(await resellers(fetchFn, source, user)).toEqual({ ok: true, value: page })
	})
})

describe("trading", () => {
	const actor = new User("alice")
	const owner = new User("bob")
	const ID = "abcdefghijklmnopqrst"

	test("closes trades by user, optionally through a past ban", async () => {
		const { calls, fetchFn } = stub(() => new Response(null, { status: 204 }))
		expect(await closeTrades(fetchFn, owner)).toBe(true)
		expect(await closeTrades(fetchFn, owner, 1234567890123)).toBe(true)
		expect(calls[0].route).toBe("closeTrades")
		expect(calls[0].body).toEqual(Buf.concat([SerialiseItem(owner), SerialiseUint64(0n)]).buf)
		expect(calls[1].body).toEqual(Buf.concat([SerialiseItem(owner), SerialiseUint64(1234567890123n)]).buf)
		expect(await closeTrades(stub(() => new Response(null, { status: 500 })).fetchFn, owner)).toBe(false)
	})

	test("reads only the actor's trades and specifies the counter when selecting copies", async () => {
		const page = { Trades: [], Available: "23" }
		const { calls, fetchFn } = stub(call => Response.json(call.route === "trades" ? page : []))
		expect(await trades(fetchFn, actor)).toEqual({ ok: true, value: page })
		expect(await tradeInventory(fetchFn, actor, owner, ID)).toEqual({ ok: true, value: [] })
		expect(calls[1].body).toEqual(Buf.concat([SerialiseItem(actor), SerialiseItem(owner), new Buf(new TextEncoder().encode(ID))]).buf)
	})

	test("accepts a fixed offer by ID, with no client-supplied price", async () => {
		const { calls, fetchFn } = stub(() => new Response(null, { status: 204 }))
		const accept = { Action: "accept", ID } as const
		expect(await changeTrade(fetchFn, actor, accept)).toBe("done")
		expect(calls[0].route).toBe("changeTrade")
		expect(calls[0].body).toEqual(Buf.concat([SerialiseItem(actor), new Buf(new TextEncoder().encode(JSON.stringify(accept)))]).buf)
	})

	test("uses Economy's new trade ID for counteroffer notifications", async () => {
		const next = "12345678901234567890"
		const { fetchFn } = stub(() => new Response(null, { status: 204, headers: { "Trade-ID": next } }))
		const change = {
			Action: "counter" as const,
			ID,
			Give: { Copies: [{ Asset: 123456789, Serial: 1 }], Currency: 0 },
			Receive: { Copies: [], Currency: 5 },
		}
		expect(await changeTradeWithID(fetchFn, actor, change)).toEqual({ outcome: "done", id: next })
	})

	test("distinguishes reserved copies, insufficient funds, and uncertain outcomes", async () => {
		for (const [status, expected] of [[409, "unavailable"], [402, "funds"], [500, "unknown"]] as const) {
			const { fetchFn } = stub(() => new Response(null, { status }))
			expect(await changeTrade(fetchFn, actor, { Action: "accept", ID })).toBe(expected)
		}
	})
})

describe("creation with a chosen ID", () => {
	const user = new User("creator")
	const lost = () => {
		throw new Error("connection closed")
	}

	test("reports a definite refusal without asking who owns the item", async () => {
		const { calls, fetchFn } = stub(() => new Response(null, { status: 400 }))
		expect(await createGroupAt(fetchFn, user, new Group("a"))).toBe("rejected")
		expect(calls.map(call => call.route)).toEqual(["createGroupAt"])
	})

	for (const [owned, outcome] of [
		[1, "done"],
		[0, "unknown"],
	] as const)
		test(`reports lost replies as ${outcome} when ownership is ${owned}`, async () => {
			const { fetchFn } = stub(({ route }) =>
				route === "ownsOne" ? new Response(Uint8Array.from([owned])) : lost()
			)
			expect(
				await createUnlimitedSourceAt(fetchFn, user, new UnlimitedSource(1))
			).toBe(outcome)
		})
})

describe("timeouts", () => {
	test("abandons a hung service, and doesn't report a creation as failed", async () => {
		using server = Bun.serve({
			fetch: () => new Promise<Response>(() => {}),
			port: 0,
		})
		const hung = ((_: string, init: RequestInit) =>
			fetch(server.url, init)) as unknown as typeof fetch
		const started = performance.now()

		const [read, created] = await Promise.all([
			balance(hung, new User("user")).then(result => {
				expect(performance.now() - started).toBeLessThan(3000)
				return result
			}),
			createUnlimitedSourceFree(hung, new User("user")),
		])

		expect(read).toEqual({ ok: false })
		expect(created).toEqual({ ok: false, unknown: true })
		expect(performance.now() - started).toBeLessThan(7000)
	}, 10_000)
})
