import { describe, expect, test } from "bun:test"
import permissionLevel, { membershipType } from "./permissionLevels"

describe("membershipType", () => {
	test("maps permission levels to membership types", () => {
		expect(membershipType(1)).toBe("Enum.MembershipType.None")
		expect(membershipType(2)).toBe("Enum.MembershipType.BuildersClub")
		expect(membershipType(5)).toBe(
			"Enum.MembershipType.OutrageousBuildersClub"
		)
	})
})

describe("permissionLevel", () => {
	test("names each staff level", () => {
		expect(permissionLevel(3)).toEqual([
			"violet",
			"fa-hammer",
			"Catalog Manager",
		])
		expect(permissionLevel(5)?.[2]).toBe("Administrator")
	})

	test("returns undefined outside the defined levels", () => {
		expect(permissionLevel(0)).toBeUndefined()
		expect(permissionLevel(6)).toBeUndefined()
	})
})
