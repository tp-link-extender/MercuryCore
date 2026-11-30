import { describe, expect, test } from "bun:test"
import { fetchTrustedRobloxUrl, isTrustedRobloxUrl } from "./robloxUrl"

describe("isTrustedRobloxUrl", () => {
	test("accepts https URLs on Roblox domains", () => {
		expect(isTrustedRobloxUrl("https://roblox.com/asset")).toBe(true)
		expect(
			isTrustedRobloxUrl("https://assetdelivery.roblox.com/v1/asset")
		).toBe(true)
		expect(isTrustedRobloxUrl("https://tr.rbxcdn.com/image.png")).toBe(true)
		expect(isTrustedRobloxUrl("https://RBXCDN.COM/image.png")).toBe(true)
	})

	test("accepts only default-port URLs without credentials", () => {
		expect(isTrustedRobloxUrl("https://user:pass@roblox.com/asset")).toBe(
			false
		)
		expect(isTrustedRobloxUrl("https://roblox.com:8443/asset")).toBe(false)
	})

	test("follows redirects only within trusted Roblox domains", async () => {
		const calls: { redirect: RequestRedirect | undefined; url: string }[] =
			[]
		const fetcher = (async (
			input: RequestInfo | URL,
			init?: RequestInit
		) => {
			const url =
				typeof input === "string"
					? input
					: input instanceof URL
						? input.href
						: input.url
			calls.push({ redirect: init?.redirect, url })

			if (calls.length === 1)
				return new Response(null, {
					headers: { Location: "https://tr.rbxcdn.com/asset" },
					status: 302,
				})

			return new Response("asset")
		}) as unknown as typeof fetch

		const response = await fetchTrustedRobloxUrl(
			fetcher,
			"https://assetdelivery.roblox.com/start"
		)

		expect(await response.text()).toBe("asset")
		expect(calls).toEqual([
			{
				redirect: "manual",
				url: "https://assetdelivery.roblox.com/start",
			},
			{ redirect: "manual", url: "https://tr.rbxcdn.com/asset" },
		])
	})

	test("rejects redirects outside the trusted Roblox domains", async () => {
		const fetcher = (async () =>
			new Response(null, {
				headers: { Location: "http://127.0.0.1/secret" },
				status: 302,
			})) as unknown as typeof fetch

		await expect(
			fetchTrustedRobloxUrl(
				fetcher,
				"https://assetdelivery.roblox.com/start"
			)
		).rejects.toThrow("outside the trusted domains")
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
