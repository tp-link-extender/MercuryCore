import { describe, expect, test } from "bun:test"
import {
	allowedTypes,
	bodyParts,
	isBodyPart,
	oneEquippable,
	packageConflicting,
	packageWearable,
} from "./character"

describe("character asset types", () => {
	test("lists each one-per-slot type once", () => {
		expect(new Set(oneEquippable).size).toBe(oneEquippable.length)
	})

	test("only allows one-per-slot types and the accumulating types", () => {
		expect(new Set(allowedTypes)).toEqual(
			new Set([...oneEquippable, 8, 17, 19, 32])
		)
	})

	test("package contents can be everything except a package", () => {
		expect(packageWearable).not.toContain(32)
		expect(packageWearable).toEqual(
			allowedTypes.filter(type => type !== 32)
		)
	})

	test("equipping a package replaces hats and one-per-slot items", () => {
		expect(new Set(packageConflicting)).toEqual(
			new Set([...oneEquippable, 8])
		)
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
