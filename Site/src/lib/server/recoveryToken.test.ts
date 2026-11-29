import { describe, expect, test } from "bun:test"
import { createRecoveryToken, hashRecoveryToken } from "./recoveryToken"

describe("createRecoveryToken", () => {
	test("creates a 256-bit base64url token", () => {
		const token = createRecoveryToken()
		expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
	})

	test("creates a different token every time", () => {
		const tokens = new Set(Array.from({ length: 100 }, createRecoveryToken))
		expect(tokens.size).toBe(100)
	})
})

describe("hashRecoveryToken", () => {
	test("hashes a token to lowercase hex", () => {
		const hash = hashRecoveryToken("token")
		expect(hash).toMatch(/^[0-9a-f]{64}$/)
	})

	test("is stable for the same token", () => {
		const token = createRecoveryToken()
		expect(hashRecoveryToken(token)).toBe(hashRecoveryToken(token))
	})

	test("differs between tokens and from the token itself", () => {
		const token = createRecoveryToken()
		const other = createRecoveryToken()
		expect(hashRecoveryToken(token)).not.toBe(token)
		expect(hashRecoveryToken(token)).not.toBe(hashRecoveryToken(other))
	})
})
