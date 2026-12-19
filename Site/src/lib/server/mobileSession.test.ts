import { expect, test } from "bun:test"
import {
	mobilePost,
	mobileUser,
	mobileUserInfo,
} from "#lib/server/mobileSession.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"

const url = new URL("https://example.test/mobileapi/login")
const user: SessionUser = {
	css: "",
	id: "fixture",
	locale: null,
	permissionLevel: 1,
	status: "Online",
	theme: 0,
	username: "TestUser",
}
const locals: App.Locals = {
	locale: "en",
	moderated: false,
	session: "fixture",
	user,
}

test("only same-origin Android form posts are accepted", () => {
	const allowed = (origin: string, contentType: string): boolean =>
		mobilePost({
			request: new Request(url, {
				headers: { "content-type": contentType, origin },
				method: "POST",
			}),
			url,
		})
	const form = "application/x-www-form-urlencoded;charset=UTF-8"
	expect(allowed(url.origin, form)).toBe(true)
	expect(
		allowed(url.origin, "Application/X-Www-Form-Urlencoded; charset=utf-8")
	).toBe(true)
	expect(allowed("", form)).toBe(false)
	expect(allowed("https://other.test", form)).toBe(false)
	expect(allowed(url.origin, "text/plain")).toBe(false)
})

test("mobile account reads require an active, unmoderated session", () => {
	expect(mobileUser(locals)).toBe(user)
	for (const invalid of [
		{ session: null },
		{ user: null },
		{ moderated: true },
	]) {
		const reply = mobileUser({ ...locals, ...invalid })
		if (!(reply instanceof Response))
			throw new TypeError("Unexpected access")
		expect(reply.status).toBe(invalid.moderated ? 403 : 401)
		expect(reply.headers.get("cache-control")).toContain("no-store")
	}
})

test("mobile profiles use the game ID and fit signed Android balances", async () => {
	const stub = (body: string, status = 200): typeof fetch =>
		Object.assign(
			(): Promise<Response> =>
				Promise.resolve(new Response(body, { status })),
			{ preconnect: fetch.preconnect }
		)
	const profile = await mobileUserInfo(stub("18446744073709551615"), user)
	expect(profile).toMatchObject({
		IsAnyBuildersClubMember: false,
		RobuxBalance: 2147483647,
		TicketsBalance: 0,
		UserID: numericUserId(user.id),
		UserName: user.username,
	})
	expect(new URL(profile.ThumbnailUrl).pathname).toBe("/api/avatar/TestUser")
	for (const permissionLevel of [2, 3, 4, 5]) {
		const member = await mobileUserInfo(stub("20"), {
			...user,
			permissionLevel,
		})
		expect(member.IsAnyBuildersClubMember).toBe(true)
	}
	const unavailable = await mobileUserInfo(stub("", 503), user)
	expect(unavailable.RobuxBalance).toBe(0)
})
