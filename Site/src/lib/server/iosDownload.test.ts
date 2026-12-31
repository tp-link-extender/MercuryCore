import { expect, test } from "bun:test"
import { iosDownload } from "./iosDownload.ts"

const release = {
	file: "Mercury-70.ipa",
	packageName: "com.mercury.client",
	sha256: "0".repeat(64),
	size: 35_555_563,
	versionCode: 70,
	versionName: "0.1.70",
}

test("resolves the current IPA from the configured setup domain", async () => {
	for (const versionCode of [70, 71]) {
		const file = `Mercury-${versionCode}.ipa`
		const result = await iosDownload(
			"example.test",
			async (url, options) => {
				expect(url).toBe("https://setup.example.test/ios/version.json")
				expect(options.redirect).toBe("error")
				return Response.json({ ...release, file, versionCode })
			}
		)
		expect(result).toBe(`https://setup.example.test/ios/${file}`)
	}
})

test("rejects invalid builds and arbitrary URLs", async () => {
	for (const patch of [
		{ packageName: "other" },
		{ sha256: "invalid" },
		{ size: 0 },
		{ versionName: "0..70" },
		{ file: "Mercury-69.ipa" },
		{ file: "https://example.org/Mercury-70.ipa" },
		{ file: "../Mercury-70.ipa" },
		{ versionCode: "70" },
		{ file: "Mercury-0.ipa", versionCode: 0 },
	])
		expect(
			await iosDownload("example.test", async () =>
				Response.json({ ...release, ...patch })
			)
		).toBeUndefined()
})

test("handles an unavailable or malformed release", async () => {
	for (const response of [
		new Response(null, { status: 404 }),
		new Response("invalid"),
		new Response(JSON.stringify(release).padEnd(8193)),
	])
		expect(
			await iosDownload("example.test", async () => response)
		).toBeUndefined()
	expect(
		await iosDownload("example.test", async () => {
			throw new Error("offline")
		})
	).toBeUndefined()
})
