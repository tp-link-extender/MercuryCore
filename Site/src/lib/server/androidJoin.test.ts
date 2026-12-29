import { expect, test } from "bun:test"
import { androidJoinStatus } from "./androidJoin.ts"

const release = {
	file: "Mercury.apk",
	packageName: "com.mercury.client",
	versionCode: 108,
	versionName: "2.99.105",
}
const legacy = "Mozilla/5.0 ROBLOX Android App 2.99.104 Phone Hybrid()"
const current = legacy.replace("2.99.104", release.versionName)
const check = (agent: string, data: object = release) =>
	androidJoinStatus(agent, "example.test", async () => Response.json(data))

test("older Android installs cannot join after a release", async () => {
	expect(await check(legacy)).toBe("outdated")
	expect(await check(current)).toBe("allowed")
	expect(await check(`${current} MercuryAndroid/107`)).toBe("outdated")
	expect(await check(`${current} MercuryAndroid/108`)).toBe("allowed")
	expect(await check(`${current} MercuryAndroid/109`)).toBe("allowed")
	expect(
		await check(`${current} MercuryAndroid/108`, {
			...release,
			versionCode: 109,
		})
	).toBe("outdated")
	expect(await check(`${current} MercuryAndroid/bad`)).toBe("outdated")
})

test("desktop clients and browsers do not depend on the Android feed", async () => {
	for (const agent of [
		null,
		"Roblox/WinInet",
		"Mozilla/5.0 (Linux; Android 15)",
	]) {
		const status = await androidJoinStatus(
			agent,
			"example.test",
			async () => {
				throw new Error("unexpected request")
			}
		)
		expect(status).toBe("allowed")
	}
})

test("Android requires a valid release from setup", async () => {
	for (const feed of [
		{},
		{ ...release, packageName: "other" },
		{ ...release, versionCode: 0 },
	])
		expect(await check(current, feed)).toBe("unavailable")
	const status = await androidJoinStatus(
		current,
		"example.test",
		async (url, options) => {
			expect(url).toBe("https://setup.example.test/android/version.json")
			expect(options.redirect).toBe("error")
			return new Response(null, { status: 503 })
		}
	)
	expect(status).toBe("unavailable")
})
