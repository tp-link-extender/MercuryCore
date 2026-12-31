import { describe, expect, test } from "bun:test"
import {
	compatibleDevice,
	downloadOrder,
	isMobileRequest,
	launcherPlatform,
	launcherUrl,
	quickPlayPath,
} from "./launcher.ts"

const windowsChrome =
	"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
const linuxFirefox =
	"Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0"
const macSafari =
	"Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
const androidChrome =
	"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36"
const iphoneSafari =
	"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1"
const chromeOs =
	"Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

test("mobile detection covers native launches, tablets, and browser hints", () => {
	const mobile = (agent: string, hint = "?0"): boolean =>
		isMobileRequest(
			new Request("https://example.com", {
				headers: { "sec-ch-ua-mobile": hint, "user-agent": agent },
			})
		)
	for (const agent of [
		androidChrome,
		"MercuryAndroid/108",
		"ROBLOX Android App 2.0 Hybrid()",
		"Mozilla/5.0 (Linux; Android 16; Tablet)",
		"Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)",
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
	])
		expect(mobile(agent)).toBe(true)
	expect(mobile("Browser", "?1")).toBe(true)
	for (const agent of [windowsChrome, linuxFirefox, macSafari, chromeOs])
		expect(mobile(agent)).toBe(false)
})

test("the mobile preference only affects mobile devices and cannot enable 2013", () => {
	for (const clientVersion of [2013, 2016])
		for (const mobileEnabled of [true, false]) {
			const place = { clientVersion, mobileEnabled }
			expect(compatibleDevice(place, false)).toBe(true)
			expect(compatibleDevice(place, true)).toBe(
				clientVersion === 2016 && mobileEnabled
			)
		}
})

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
	test("identifies iOS devices even when the agent mentions Mac OS X", () => {
		for (const agent of [
			iphoneSafari,
			"Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)",
			"Mozilla/5.0 (iPod touch; CPU OS 15_0 like Mac OS X)",
		])
			expect(launcherPlatform(agent)).toBe("ios")
	})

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
	expect(downloadOrder[launcherPlatform(iphoneSafari)]).toEqual([
		"ios",
		"android",
		"windows",
		"linux",
	])
	expect(downloadOrder[launcherPlatform(androidChrome)]).toEqual([
		"android",
		"ios",
		"windows",
		"linux",
	])
	expect(downloadOrder[launcherPlatform(linuxFirefox)]).toEqual([
		"linux",
		"windows",
		"android",
		"ios",
	])
	for (const agent of [windowsChrome, macSafari, chromeOs, null])
		expect(downloadOrder[launcherPlatform(agent)]).toEqual([
			"windows",
			"linux",
			"android",
			"ios",
		])
})

test("only the iOS download needs a version lookup", () => {
	expect(launcherUrl("example.test", "ios")).toBe("/download/ios")
	expect(launcherUrl("example.test", "android")).toBe(
		"https://setup.example.test/android/Mercury.apk"
	)
	expect(launcherUrl("example.test", "other")).toBe(
		launcherUrl("example.test", "windows")
	)
})
