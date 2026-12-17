import { afterEach, beforeEach, expect, jest, test } from "bun:test"
import { resultRange } from "../resultRange.ts"
import { FriendSearch } from "./friendSearch.ts"

beforeEach(() => {
	jest.useFakeTimers()
})

afterEach(() => {
	jest.useRealTimers()
})

test("rapid typing submits only the latest value after 250 ms", () => {
	const search = new FriendSearch()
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
	const search = new FriendSearch()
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

test("switching tabs cancels a pending search", () => {
	const search = new FriendSearch()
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
