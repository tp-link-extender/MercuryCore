import { describe, expect, test } from "bun:test"
import permissionLevel, {
	autoApproveAssets,
	canManageLimiteds,
	membershipType,
} from "./permissionLevels"

test("asset uploads are automatically approved from Catalog Manager upwards", () => {
	for (const level of [1, 2]) expect(autoApproveAssets(level)).toBe(false)
	for (const level of [3, 4, 5]) expect(autoApproveAssets(level)).toBe(true)
})

test("only Catalog Managers and Administrators can manage Limiteds", () => {
	for (const level of [1, 2, 4, 6])
		expect(canManageLimiteds(level)).toBe(false)
	for (const level of [3, 5]) expect(canManageLimiteds(level)).toBe(true)
})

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
