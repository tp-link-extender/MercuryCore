import { describe, expect, test } from "bun:test"
import { readablePath, redactSearch } from "./redact"

describe("readablePath", () => {
	test("decodes ordinary paths", () => {
		expect(readablePath("/user/caf%C3%A9")).toBe("/user/café")
	})

	test("leaves malformed paths and control characters encoded", () => {
		for (const path of ["/%FF", "/a%0Ab", "/%1B[2J", "/%C2%9B2J"])
			expect(readablePath(path)).toBe(path)
	})
})

describe("redactSearch", () => {
	test("redacts each credential parameter", () => {
		for (const name of [
			"session",
			"joinTicket",
			"ticket",
			"serverTicket",
			"downloadTicket",
			"insertTicket",
			"studioProof",
			"privateTicket",
			"privateServer",
		])
			expect(redactSearch(`?${name}=abc123`)).toBe(`?${name}=[redacted]`)
	})

	test("keeps other parameters and their order", () => {
		expect(
			redactSearch(
				"?autopilot=Baseplate&ticket=abc&privateServer=xyz&a=1"
			)
		).toBe(
			"?autopilot=Baseplate&ticket=[redacted]&privateServer=[redacted]&a=1"
		)
	})

	test("is not fooled by case or by parameters that merely end in the same name", () => {
		expect(redactSearch("?TICKET=abc")).toBe("?TICKET=[redacted]")
		expect(redactSearch("?myticket=abc")).toBe("?myticket=abc")
	})

	test("leaves searches without credentials alone", () => {
		expect(redactSearch("")).toBe("")
		expect(redactSearch("?q=ticket")).toBe("?q=ticket")
	})
})
