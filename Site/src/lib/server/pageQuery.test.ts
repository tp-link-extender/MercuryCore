import { describe, expect, test } from "bun:test"
import { isRedirect } from "@sveltejs/kit"
import pageQuery, { lastPage } from "./pageQuery"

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

// Follows redirects the way the browser does, and gives up if they never settle
const settle = (path: string, pages: number) => {
	let target = path
	for (let hops = 0; hops < 5; hops++) {
		const url = new URL(target, "https://mercury.test")
		try {
			const { checkPages } = pageQuery(url)
			checkPages(pages)
			return { hops, target }
		} catch (error) {
			if (!isRedirect(error)) throw error
			target = error.location
		}
	}
	throw new Error(`${path} redirects never settle`)
}

describe("lastPage", () => {
	test("is the number of pages when there are some", () => {
		expect(lastPage(1)).toBe(1)
		expect(lastPage(3)).toBe(3)
	})

	test("is the first page when the list is empty", () => {
		expect(lastPage(0)).toBe(1)
		expect(lastPage(-2)).toBe(1)
	})

	test("is the first page when the count isn't a safe integer", () => {
		for (const pages of [Number.NaN, Number.POSITIVE_INFINITY, 1.5])
			expect(lastPage(pages)).toBe(1)
	})
})

describe("empty lists", () => {
	test("redirect a later page once to the first page", () => {
		expect(settle("/games?p=3", 0)).toEqual({
			hops: 1,
			target: "/games?p=1",
		})
	})

	test("stay on the first page without redirecting", () => {
		expect(settle("/games?p=1", 0)).toEqual({
			hops: 0,
			target: "/games?p=1",
		})
		expect(settle("/friends?tab=requests&p=1", 0)).toEqual({
			hops: 0,
			target: "/friends?tab=requests&p=1",
		})
		expect(settle("/groups?p=1", 0)).toEqual({
			hops: 0,
			target: "/groups?p=1",
		})
	})
})

describe("invalid pages", () => {
	test("redirect once to the first page", () => {
		expect(settle("/games?p=0", 3)).toEqual({
			hops: 1,
			target: "/games?p=1",
		})
		expect(settle("/games?p=abc", 3)).toEqual({
			hops: 1,
			target: "/games?p=1",
		})
		expect(settle("/catalog?p=0", 3)).toEqual({
			hops: 1,
			target: "/catalog?p=1",
		})
		expect(settle("/catalog?p=abc", 3)).toEqual({
			hops: 1,
			target: "/catalog?p=1",
		})
		expect(settle("/friends?tab=requests&p=0", 3)).toEqual({
			hops: 1,
			target: "/friends?tab=requests&p=1",
		})
		expect(settle("/friends?tab=requests&p=abc", 3)).toEqual({
			hops: 1,
			target: "/friends?tab=requests&p=1",
		})
		expect(settle("/groups?p=0", 3)).toEqual({
			hops: 1,
			target: "/groups?p=1",
		})
		expect(settle("/groups?p=abc", 3)).toEqual({
			hops: 1,
			target: "/groups?p=1",
		})
	})

	test("keep other query parameters when redirecting", () => {
		expect(settle("/catalog?p=0&tab=Shirts", 3)).toEqual({
			hops: 1,
			target: "/catalog?p=1&tab=Shirts",
		})
		expect(settle("/friends?q=alice&p=3", 2)).toEqual({
			hops: 1,
			target: "/friends?q=alice&p=2",
		})
	})

	test("redirect a page beyond the end once to the last page", () => {
		expect(settle("/games?p=3", 2)).toEqual({
			hops: 1,
			target: "/games?p=2",
		})
		expect(settle("/games?p=2", 1)).toEqual({
			hops: 1,
			target: "/games?p=1",
		})
	})

	test("settle on a valid page whatever the input", () => {
		for (const path of [
			"/games?p=0",
			"/games?p=1.5",
			"/games?p=-4",
			"/games?p=99999999999999999999",
			"/catalog?p=0&tab=Shirts",
			"/friends?tab=requests&p=abc",
			"/groups",
		])
			for (const pages of [1, 2, 7])
				expect(settle(path, pages).hops).toBeLessThanOrEqual(1)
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
