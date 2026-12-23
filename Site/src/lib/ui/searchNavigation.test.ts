import { afterEach, beforeEach, expect, jest, test } from "bun:test"
import { resultRange } from "../resultRange.ts"
import { SearchNavigation } from "./searchNavigation.ts"

beforeEach(() => {
	jest.useFakeTimers()
})

afterEach(() => {
	jest.useRealTimers()
})

test("rapid typing submits only the latest value after 250 ms", () => {
	const search = new SearchNavigation()
	const queries: string[] = []
	for (const query of ["a", "al", "alice"]) {
		search.schedule(() => queries.push(query))
		jest.advanceTimersByTime(100)
	}
	jest.advanceTimersByTime(149)
	expect(queries).toEqual([])
	jest.advanceTimersByTime(1)
	expect(queries).toEqual(["alice"])
})

test("changing or clearing the search resets pagination and preserves the tab", async () => {
	const search = new SearchNavigation()
	const current = new URL(
		"https://mercury.test/friends?tab=friends&q=alice&p=3"
	)
	const urls: string[] = []
	function navigate(url: URL): Promise<void> {
		urls.push(url.search)
		return Promise.resolve()
	}
	await search.submit(current.href, " alice ", navigate)
	expect(urls).toEqual([])
	await search.submit(current.href, " Bob ", navigate)
	expect(
		search.isSearch("goto", new URL("?tab=friends&q=Bob", current))
	).toBe(true)
	await search.submit(current.href, "", navigate)
	expect(urls).toEqual(["?tab=friends&q=Bob", "?tab=friends"])
})

test("Catalog navigation keeps the selected filters and recognises only its own destination", async () => {
	const search = new SearchNavigation()
	const current = "https://mercury.test/catalog?tab=Hats&p=3"
	const urls: URL[] = []
	await search.submit(
		current,
		" purple ",
		url => {
			urls.push(url)
			return Promise.resolve()
		},
		"/catalog?tab=Hats&limited=1&from=10"
	)
	expect(urls[0].search).toBe("?tab=Hats&limited=1&from=10&q=purple")
	expect(search.isSearch("goto", urls[0])).toBe(true)
	expect(search.isSearch("goto", new URL(current))).toBe(false)
	expect(search.isSearch("popstate", urls[0])).toBe(false)
})

test("switching tabs cancels a pending search", () => {
	const search = new SearchNavigation()
	const submit = jest.fn()
	search.schedule(submit)
	const next = new URL("https://mercury.test/friends?tab=following")
	if (!search.isSearch("link", next)) search.cancel()
	jest.advanceTimersByTime(300)
	expect(submit).not.toHaveBeenCalled()
})

test("ranges use the actual page length and group thousands", () => {
	expect(resultRange(0, 0, 0)).toBe("0 of 0")
	expect(resultRange(50, 50, 1234)).toBe("51-100 of 1,234")
	expect(resultRange(500, 1, 501)).toBe("501-501 of 501")
})
