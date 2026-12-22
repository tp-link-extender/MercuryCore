import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import {
	scriptDeliveryAllowed,
	scriptReviewMatches,
	scriptVersionMatches,
} from "./scriptDelivery.ts"

const bytes = new TextEncoder().encode('-- <script>\r\nprint("hello")\r\n')
const version = createHash("sha256").update(bytes).digest("hex")
const changed = new TextEncoder().encode('-- <script>\nprint("hello")\n')
const changedVersion = createHash("sha256").update(changed).digest("hex")
const visible = { fileVersion: version, type: 5, visibility: "Visible" }
const pending = { ...visible, visibility: "Pending" }

describe("script delivery", () => {
	test("matches exact bytes including line endings", () => {
		expect(scriptVersionMatches(bytes, version)).toBe(true)
		expect(scriptVersionMatches(changed, version)).toBe(false)
		expect(scriptVersionMatches(bytes, undefined)).toBe(false)
		expect(scriptVersionMatches(bytes, "legacy")).toBe(false)
	})

	test("only delivers visible scripts with an approved version", () => {
		expect(scriptDeliveryAllowed(visible, bytes)).toBe(true)
		expect(scriptDeliveryAllowed(visible, changed)).toBe(false)
		expect(scriptDeliveryAllowed(pending, bytes)).toBe(false)
		expect(
			scriptDeliveryAllowed(
				{ ...visible, visibility: "Moderated" },
				bytes
			)
		).toBe(false)
		expect(scriptDeliveryAllowed({ ...visible, type: 3 }, bytes)).toBe(
			false
		)
		expect(scriptDeliveryAllowed(undefined, bytes)).toBe(false)
	})

	test("preserves existing unversioned visible scripts only", () => {
		expect(
			scriptDeliveryAllowed({ ...visible, fileVersion: undefined }, bytes)
		).toBe(true)
		expect(
			scriptDeliveryAllowed({ ...pending, fileVersion: undefined }, bytes)
		).toBe(false)
		expect(
			scriptDeliveryAllowed(
				{
					...visible,
					fileVersion: undefined,
					visibility: "Moderated",
				},
				bytes
			)
		).toBe(false)
	})
})

describe("script review", () => {
	test("requires the pending version of that script and exact file bytes", () => {
		expect(scriptReviewMatches(pending, bytes, version)).toBe(true)
		expect(scriptReviewMatches(pending, bytes, changedVersion)).toBe(false)
		expect(scriptReviewMatches(pending, changed, version)).toBe(false)
		expect(
			scriptReviewMatches(
				{ ...pending, fileVersion: changedVersion },
				bytes,
				version
			)
		).toBe(false)
		expect(scriptReviewMatches(visible, bytes, version)).toBe(false)
		expect(
			scriptReviewMatches({ ...pending, type: 3 }, bytes, version)
		).toBe(false)
		expect(scriptReviewMatches(undefined, bytes, version)).toBe(false)
	})

	test("cannot review an unversioned pending script or arbitrary placeholder", () => {
		expect(
			scriptReviewMatches(
				{ ...pending, fileVersion: undefined },
				bytes,
				version
			)
		).toBe(false)
		expect(
			scriptReviewMatches(
				{ ...pending, fileVersion: "legacy" },
				bytes,
				"legacy"
			)
		).toBe(false)
	})
})
