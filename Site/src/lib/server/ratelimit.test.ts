import { describe, expect, test } from "bun:test"
import {
	addressNetwork,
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

describe("addressNetwork", () => {
	test("groups IPv6 addresses by their /64", () => {
		const network = "2001:db8:0:1::/64"
		expect(addressNetwork("2001:db8:0:1::1")).toBe(network)
		expect(addressNetwork("2001:0DB8:0:1:ffff:1:2:3")).toBe(network)
		expect(addressNetwork("2001:db8:0:2::1")).not.toBe(network)
		expect(addressNetwork("::1")).toBe("0:0:0:0::/64")
	})

	test("keeps IPv4 and scoped addresses whole", () => {
		expect(addressNetwork("203.0.113.1")).toBe("203.0.113.1")
		expect(addressNetwork("::ffff:203.0.113.1")).not.toBe(
			addressNetwork("::ffff:203.0.113.2")
		)
		expect(addressNetwork("fe80::1%eth0")).toBe("fe80::1%eth0")
	})
})

describe("ratelimited", () => {
	test("counts one IPv6 network together", () => {
		const c = category()
		expect(ratelimited(c, () => "2001:db8::1", 60, 1)).toBe(false)
		expect(ratelimited(c, () => "2001:db8::2", 60, 1)).toBe(true)
	})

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
