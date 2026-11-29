import { describe, expect, test } from "bun:test"
import formData from "./formData"

const request = (body: string) =>
	new Request("https://mercury.test/form", {
		body,
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		method: "POST",
	})

describe("formData", () => {
	test("reads string fields", async () => {
		expect(await formData(request("name=Mercury&age=2"))).toEqual({
			age: "2",
			name: "Mercury",
		})
	})

	test("returns an empty object for an empty form", async () => {
		expect(await formData(request(""))).toEqual({})
	})

	test("keeps the last value for a repeated field", async () => {
		expect(await formData(request("a=1&a=2"))).toEqual({ a: "2" })
	})

	test("does not pollute the object prototype", async () => {
		const data = await formData(request("__proto__=polluted&constructor=x"))
		expect(Object.hasOwn(data, "__proto__")).toBe(false)
		expect(({} as { polluted?: string }).polluted).toBeUndefined()
	})
})
