import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { meshRerenderAllowed } from "./assetDelivery.ts"

const bytes = new Uint8Array([1, 2, 3])
const fileVersion = createHash("sha256").update(bytes).digest("hex")

test("only visible meshes can be rerendered without a stored version", () => {
	const visible = { visibility: "Visible" }
	expect(meshRerenderAllowed(visible, bytes)).toBe(true)
	expect(meshRerenderAllowed({ ...visible, fileVersion: null }, bytes)).toBe(
		true
	)
	expect(meshRerenderAllowed(visible, undefined)).toBe(false)
	expect(meshRerenderAllowed({ visibility: "Pending" }, bytes)).toBe(false)
})

for (const visibility of ["Visible", "Pending", "Moderated"])
	test(`rerendering a versioned ${visibility} mesh requires matching bytes`, () => {
		const asset = { fileVersion, visibility }
		expect(meshRerenderAllowed(asset, bytes)).toBe(
			visibility !== "Moderated"
		)
		expect(meshRerenderAllowed(asset, bytes.slice(1))).toBe(false)
		expect(meshRerenderAllowed(asset, undefined)).toBe(false)
	})
