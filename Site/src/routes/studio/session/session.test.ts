import { expect, test } from "bun:test"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { GET } from "./+server.ts"

const locals: App.Locals = {
	locale: "en",
	moderated: false,
	session: "fixture",
	user: {
		css: "",
		id: "studio-user",
		locale: null,
		permissionLevel: 1,
		status: "Online",
		theme: 0,
		username: "TestUser",
	},
}

test("Studio receives the same decimal identity as the game client", async () => {
	const response = GET({ locals })
	expect(response.headers.get("cache-control")).toContain("no-store")
	expect(response.headers.get("content-type")).toContain("text/plain")
	expect(await response.text()).toBe(String(numericUserId("studio-user")))
})

test("missing, expired and moderated sessions cannot authorize Studio", async () => {
	for (const state of [
		{ session: null },
		{ user: null },
		{ moderated: true },
	]) {
		const response = GET({ locals: { ...locals, ...state } })
		expect(response.status).toBe(200)
		expect(await response.text()).toBe("0")
	}
})
