import { describe, expect, test } from "bun:test"
import { isTrustedRobloxUrl } from "./robloxUrl"

describe("isTrustedRobloxUrl", () => {
	test("accepts https URLs on Roblox domains", () => {
		expect(isTrustedRobloxUrl("https://roblox.com/asset")).toBe(true)
		expect(
			isTrustedRobloxUrl("https://assetdelivery.roblox.com/v1/asset")
		).toBe(true)
		expect(isTrustedRobloxUrl("https://tr.rbxcdn.com/image.png")).toBe(true)
		expect(isTrustedRobloxUrl("https://RBXCDN.COM/image.png")).toBe(true)
	})

	test("rejects other hosts", () => {
		expect(isTrustedRobloxUrl("https://evil.com/roblox.com")).toBe(false)
		expect(isTrustedRobloxUrl("https://roblox.com.evil.com/")).toBe(false)
		expect(isTrustedRobloxUrl("https://notroblox.com/")).toBe(false)
	})

	test("rejects other schemes and malformed values", () => {
		expect(isTrustedRobloxUrl("http://roblox.com/asset")).toBe(false)
		// oxlint-disable-next-line eslint/no-script-url -- testing that the scheme is rejected
		expect(isTrustedRobloxUrl("javascript:alert(1)")).toBe(false)
		expect(isTrustedRobloxUrl("data:text/html,x")).toBe(false)
		expect(isTrustedRobloxUrl("//roblox.com/asset")).toBe(false)
		expect(isTrustedRobloxUrl("not a url")).toBe(false)
	})
})
