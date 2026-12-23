import { expect, test } from "bun:test"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { GET as currentUser } from "../../(rbxclient)/game/GetCurrentUser.ashx/+server.ts"
import { GET as startPage } from "../../(rbxclient)/My/Places.aspx/+server.ts"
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

test("2013 Studio opens Develop with a remembered session", async () => {
	const response = startPage({ locals })
	expect(response.status).toBe(303)
	expect(response.headers.get("location")).toBe("/studio/places")
	expect(response.headers.get("cache-control")).toContain("no-store")
	expect(await currentUser({ locals }).text()).toBe(
		String(numericUserId("studio-user"))
	)
})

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
		const event = { locals: { ...locals, ...state } }
		const response = GET(event)
		expect(startPage(event).headers.get("location")).toBe("/studio/login")
		expect(await currentUser(event).text()).toBe("0")
		expect(response.status).toBe(200)
		expect(await response.text()).toBe("0")
	}
})
