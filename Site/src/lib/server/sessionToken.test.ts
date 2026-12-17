import { describe, expect, test } from "bun:test"
import { createSessionToken, hashSessionToken } from "./sessionToken"

describe("createSessionToken", () => {
	test("creates a 256-bit base64url token", () => {
		const token = createSessionToken()
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
	})

	test("creates a different token every time", () => {
		const tokens = new Set(Array.from({ length: 100 }, createSessionToken))
		expect(tokens.size).toBe(100)
	})
})

describe("hashSessionToken", () => {
	test("hashes a token to lowercase hex", () => {
		const hash = hashSessionToken("token")
		expect(hash).toMatch(/^[0-9a-f]{64}$/)
	})

	test("is stable for the same token and differs between tokens", () => {
		const token = createSessionToken()
		expect(hashSessionToken(token)).toBe(hashSessionToken(token))
		expect(hashSessionToken(token)).not.toBe(
			hashSessionToken(createSessionToken())
		)
		expect(hashSessionToken(token)).not.toBe(token)
	})
})
