import { expect, test } from "bun:test"
import { studioVersion } from "./upload.ts"

for (const version of ["2013", "2016"] as const)
	test(`Studio ${version} can identify its upload from CEF or WinHTTP`, () => {
		const url = "https://example.test/studio/places/123456789/publish"
		for (const agent of ["Mozilla/5.0", `MercuryStudio/${version}`])
			expect(
				studioVersion(
					new Request(url, {
						headers: {
							"user-agent": agent,
							"x-mercury-studio-version": version,
						},
					})
				)
			).toBe(version)
	})

test("unsupported or conflicting versions cannot overwrite a place", () => {
	for (const version of ["", "2015", "2016"])
		expect(() =>
			studioVersion(
				new Request("https://example.test/studio/publish", {
					headers: {
						"user-agent": "MercuryStudio/2013",
						"x-mercury-studio-version": version,
					},
				})
			)
		).toThrow()
})
