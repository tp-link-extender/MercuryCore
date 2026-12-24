import { expect, test } from "bun:test"
import { readTickets } from "./ticketList"

const read = (body: string | ReadableStream): Promise<string[] | null> =>
	readTickets(new Request("http://localhost", { body, method: "POST" }))

const longest = "a".repeat(64)

test("reads a list of tickets", async () => {
	expect(await read('["abc","d_e-F"]')).toEqual(["abc", "d_e-F"])
	expect(await read("[]")).toEqual([])
	expect(
		await read(JSON.stringify(Array.from({ length: 200 }, () => longest)))
	).toHaveLength(200)
})

test.each([
	"",
	"abc",
	"null",
	'"abc"',
	'{"length":0}',
	"[1]",
	'[["abc"]]',
	'[""]',
	'["a b"]',
	String.raw`["abc\n"]`,
	`["${longest}a"]`,
	JSON.stringify(Array.from({ length: 201 }, () => "a")),
	`["abc"]${" ".repeat(16_384)}`,
])("refuses %p", async body => {
	expect(await read(body)).toBeNull()
})

test("stops reading a body that is too long", async () => {
	let sent = 0
	const endless = new ReadableStream({
		pull(controller) {
			sent += 1024
			controller.enqueue(new Uint8Array(1024))
		},
	})
	expect(await read(endless)).toBeNull()
	expect(sent).toBeLessThan(32_768)
})

test("answers a request that is too long, as the adapter passes it on", async () => {
	const server = Bun.serve({
		// Bun never finishes cancelling the body of a request that wraps another one
		fetch: async request =>
			Response.json(await readTickets(new Request(request))),
		hostname: "127.0.0.1",
		port: 0,
	})
	try {
		const res = await fetch(server.url, {
			body: " ".repeat(1_000_000),
			method: "POST",
			signal: AbortSignal.timeout(2000),
		})
		expect(await res.json()).toBeNull()
	} finally {
		await server.stop(true)
	}
})
