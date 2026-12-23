import { describe, expect, test } from "bun:test"
import {
	ratelimit,
	ratelimited,
	ratelimitKey,
	ratelimitRemote,
	ratelimitRemoteKey,
	tooManyRequests,
} from "./ratelimit"

const address = () => "203.0.113.1"
const throwingAddress = () => {
	throw new Error("no address")
}
const throwingAddress2 = () => {
	throw new Error("no address either")
}

// Each test gets its own category, as the counters are shared for the life of the process
let nextCategory = 0
const category = () => `ratelimit-test-${nextCategory++}`

const issues = (message: string) => ({ message })

describe("ratelimited", () => {
	test("allows the maximum and then blocks", () => {
		const c = category()
		expect(ratelimited(c, address, 60, 2)).toBe(false)
		expect(ratelimited(c, address, 60, 2)).toBe(false)
		expect(ratelimited(c, address, 60, 2)).toBe(true)
	})

	test("shares one bucket when the address can't be determined", () => {
		const c = category()
		expect(ratelimited(c, throwingAddress, 60, 1)).toBe(false)
		expect(ratelimited(c, throwingAddress2, 60, 1)).toBe(true)
	})
})

describe("ratelimit", () => {
	test("returns a 429 failure once the limit is passed", () => {
		const c = category()
		expect(ratelimit(c, address, 60, 1)).toBeUndefined()

		const failure = ratelimit(c, address, 60, 1)
		expect(failure?.status).toBe(429)
		expect(failure?.data).toEqual({ msg: tooManyRequests })
	})
})

describe("ratelimitKey", () => {
	test("counts each key separately", () => {
		const c = category()
		expect(ratelimitKey(c, "user-a", 60, 1)).toBeUndefined()
		expect(ratelimitKey(c, "user-b", 60, 1)).toBeUndefined()
		expect(ratelimitKey(c, "user-a", 60, 1)?.status).toBe(429)
	})
})

describe("ratelimitRemote", () => {
	test("reports through the issues callback", () => {
		const c = category()
		expect(ratelimitRemote(issues, c, address, 60, 1)).toBeUndefined()
		expect(ratelimitRemote(issues, c, address, 60, 1)).toEqual({
			message: tooManyRequests,
		})
	})
})

describe("ratelimitRemoteKey", () => {
	test("counts each key separately", () => {
		const c = category()
		expect(ratelimitRemoteKey(issues, c, "user-a", 60, 1)).toBeUndefined()
		expect(ratelimitRemoteKey(issues, c, "user-b", 60, 1)).toBeUndefined()
		expect(ratelimitRemoteKey(issues, c, "user-a", 60, 1)).toEqual({
			message: tooManyRequests,
		})
	})
})
