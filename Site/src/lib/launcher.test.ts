import { describe, expect, test } from "bun:test"
import { downloadOrder, launcherPlatform, quickPlayPath } from "./launcher.ts"

const windowsChrome =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
const linuxFirefox =
	"Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0"
const macSafari =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
const androidChrome =
	"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
const chromeOs =
	"Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

test("only the Android Client needs the place URL before quick play", () => {
	const place = { id: 42, name: "Race / Track" }
	for (const agent of [
		"ROBLOX Android App 2.0 Hybrid()",
		"MercuryAndroid/108",
	])
		expect(quickPlayPath(agent, place)).toBe("/place/42/Race-Track")
	for (const agent of [androidChrome, windowsChrome, linuxFirefox, macSafari])
		expect(quickPlayPath(agent, place)).toBeUndefined()
})

describe("launcherPlatform", () => {
	test("finds Windows", () => {
		expect(launcherPlatform(windowsChrome)).toBe("windows")
	})

	test("finds desktop Linux", () => {
		expect(launcherPlatform(linuxFirefox)).toBe("linux")
	})

	test("treats macOS as other, since there's no launcher for it", () => {
		expect(launcherPlatform(macSafari)).toBe("other")
	})

	test("detects Android before Linux and keeps Chrome OS separate", () => {
		expect(launcherPlatform(androidChrome)).toBe("android")
		expect(
			launcherPlatform("Mozilla/5.0 (Linux; Android 16; Tablet)")
		).toBe("android")
		expect(launcherPlatform(chromeOs)).toBe("other")
	})

	test("is other when there's no User-Agent", () => {
		expect(launcherPlatform(null)).toBe("other")
		expect(launcherPlatform(undefined)).toBe("other")
		expect(launcherPlatform("")).toBe("other")
	})
})

test("offers each platform once with the matching download first", () => {
	expect(downloadOrder[launcherPlatform(androidChrome)]).toEqual([
		"android",
		"windows",
		"linux",
	])
	expect(downloadOrder[launcherPlatform(linuxFirefox)]).toEqual([
		"linux",
		"windows",
		"android",
	])
	for (const agent of [windowsChrome, macSafari, chromeOs, null])
		expect(downloadOrder[launcherPlatform(agent)]).toEqual([
			"windows",
			"linux",
			"android",
		])
})
