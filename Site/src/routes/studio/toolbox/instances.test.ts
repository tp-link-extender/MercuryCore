import { expect, test } from "bun:test"
import { validateModelUpload } from "#lib/server/modelUpload.ts"
import { toolboxInstance } from "./instances.ts"

test("Studio media inserts are models referencing the Site asset", () => {
	const url = "http://mercs.dev/asset?id=123456789"
	for (const kind of ["Sound", "Decal", "Mesh"] as const) {
		const xml = toolboxInstance(kind, "Rock & <stone>", url)
		expect(validateModelUpload(new TextEncoder().encode(xml).buffer)).toBe(
			true
		)
		expect(xml).toContain("Rock &amp; &lt;stone&gt;")
		expect(xml).toContain(`<url>${url}</url>`)
		if (kind === "Mesh") {
			expect(xml).toContain('class="Part"')
			expect(xml).toContain('class="SpecialMesh"')
			expect(xml).toContain('name="MeshType">5</token>')
		}
	}
})

test("Toolbox scripts are disabled and cannot escape their source field", () => {
	const xml = toolboxInstance(
		"Script",
		"Example",
		"print(\"</ProtectedString><Item class='Script'>\")"
	)
	expect(validateModelUpload(new TextEncoder().encode(xml).buffer)).toBe(true)
	expect(xml).toContain('<bool name="Disabled">true</bool>')
	expect(xml).toContain("&lt;/ProtectedString&gt;")
	expect(xml.match(/<Item /g)).toHaveLength(1)
})
