import { describe, expect, test } from "bun:test"
import {
	allowedTypes,
	bodyParts,
	isBodyPart,
	oneEquippable,
	packageWearable,
} from "./character"

describe("character asset types", () => {
	test("lists each one-per-slot type once", () => {
		expect(oneEquippable).toEqual(
			expect.arrayContaining([
				2, 11, 12, 17, 18, 25, 26, 27, 28, 29, 30, 31,
			])
		)
		expect(new Set(oneEquippable).size).toBe(oneEquippable.length)
	})

	test("only allows one-per-slot types and the accumulating types", () => {
		expect(allowedTypes).toEqual([...oneEquippable, 8, 19, 32])
	})

	test("package contents can be everything except a package", () => {
		expect(packageWearable).not.toContain(32)
		expect(packageWearable).toEqual(
			allowedTypes.filter(type => type !== 32)
		)
	})

	test("hats share the three-item limit across packages and individual items", () => {
		expect(oneEquippable).not.toContain(8)
		expect(packageWearable).toContain(8)
	})
})

describe("isBodyPart", () => {
	test("accepts every body part", () => {
		for (const part of bodyParts) expect(isBodyPart(part)).toBe(true)
	})

	test("rejects anything else", () => {
		for (const part of ["", "head", "Torso ", "Hat"])
			expect(isBodyPart(part)).toBe(false)
	})
})
