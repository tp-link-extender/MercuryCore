import { describe, expect, test } from "bun:test"
import { createToken, hashToken } from "./token"

describe("createToken", () => {
	test("creates a 256-bit base64url token", () => {
		const token = createToken()
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
	})

	test("creates a different token every time", () => {
		const tokens = new Set(Array.from({ length: 100 }, createToken))
		expect(tokens.size).toBe(100)
	})
})

describe("hashToken", () => {
	test("hashes a token to lowercase hex", () => {
		const hash = hashToken("token")
		expect(hash).toMatch(/^[0-9a-f]{64}$/)
	})

	test("is stable for the same token and differs between tokens", () => {
		const token = createToken()
		expect(hashToken(token)).toBe(hashToken(token))
		expect(hashToken(token)).not.toBe(hashToken(createToken()))
		expect(hashToken(token)).not.toBe(token)
	})
})
