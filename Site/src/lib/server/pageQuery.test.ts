import { describe, expect, test } from "bun:test"
import { isRedirect } from "@sveltejs/kit"
import pageQuery from "./pageQuery"

const redirectOf = (run: () => unknown) => {
	try {
		run()
	} catch (error) {
		if (isRedirect(error)) return error
		throw error
	}
	throw new Error("expected a redirect")
}

describe("pageQuery", () => {
	test("reads the page number", () => {
		const url = new URL("https://mercury.test/catalog?p=3")
		expect(pageQuery(url)).toMatchObject({ page: 3 })
	})

	test("uses the first page when none is given", () => {
		expect(pageQuery(new URL("https://mercury.test/catalog")).page).toBe(1)
	})

	test("redirects invalid pages to the first page", () => {
		const url = new URL("https://mercury.test/catalog?p=abc")
		const redirect = redirectOf(() => pageQuery(url))
		expect(redirect.status).toBe(303)
		expect(redirect.location).toBe("/catalog?p=1")
	})

	test("keeps a valid page", () => {
		const url = new URL("https://mercury.test/catalog?p=2")
		expect(pageQuery(url).page).toBe(2)
	})
})

describe("checkPages", () => {
	test("allows a page that exists", () => {
		const url = new URL("https://mercury.test/catalog?p=2")
		const { checkPages } = pageQuery(url)
		expect(() => checkPages(2)).not.toThrow()
	})

	test("redirects to the last page when the page is beyond the end", () => {
		const url = new URL("https://mercury.test/catalog?p=9")
		const { checkPages } = pageQuery(url)
		const redirect = redirectOf(() => checkPages(4))
		expect(redirect.status).toBe(303)
		expect(redirect.location).toBe("/catalog?p=4")
	})
})
