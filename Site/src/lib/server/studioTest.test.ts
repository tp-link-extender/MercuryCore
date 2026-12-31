import { expect, test } from "bun:test"
import manifest from "./loadscripts.manifest.json"
import { localTemplate } from "./localTemplate.ts"
import { studioProofSlot } from "./studioInsertion.ts"
import { buildStudioHost, studioHostValues, studioTest } from "./studioTest.ts"

const values = studioHostValues("example.com")

test("Studio clients and hosts share a local test session without place credentials", () => {
	expect(studioTest.address).toBe("localhost")
	expect(studioTest.port).toBe(53640)
	expect(studioTest.userId).toBe(0)
	expect(values).toMatchObject({
		MAP_LOCATION: "",
		PLACE_ID: 0,
		SERVER_PORT: studioTest.port,
		SERVER_TICKET: "",
	})
})

for (const template of ["host", "host2016"] as const) {
	const current = await localTemplate(
		`../data/server/loadscripts/${template}.lua`,
		manifest[template]
	)
	test.skipIf(!current)(
		`${template} supports Studio Start Server`,
		async () => {
			const script = await buildStudioHost(template, "example.com")
			expect(script).toContain("53640")
			if (template === "host")
				expect(script).toContain(
					`asset?id=%%d&insert=1&studioProof=${studioProofSlot}`
				)
			else expect(script).not.toContain("studioProof")
			expect(script).not.toContain("/game/serverpresence")
			expect(script).not.toContain("_SERVER_TICKET")
		}
	)
}
