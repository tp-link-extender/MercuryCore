import { redirect } from "@sveltejs/kit"
import { pageNumber } from "#lib/pageNumber.ts"

/**
 * Finds the last page of a list. An empty list still has a first page, so a count below 1 (or one that isn't a safe integer) gives 1 rather than 0, which would redirect back and forth with the first page.
 */
export const lastPage = (pages: number): number =>
	Number.isSafeInteger(pages) && pages >= 1 ? pages : 1

/**
 * Helper function to parse the page number from a URL object.
 * @param url The URL object to parse the page from
 * @returns An object containing the page, as well as a function to check if the current page exceeds the total number of pages.
 * @example
 * const { page, checkPages } = pageQuery(url)
 * const [things, pages] = await dbQuery<[Thing[], number]>(thingQuery, qp)
 * checkPages(pages)
 */
const pageQuery = (url: URL) => {
	// Built from a copy of the query, rather than by changing the request's URL: SvelteKit's URL doesn't reflect changes to its searchParams in its search, so the redirect kept the page that was asked for, and the browser looped on it
	const redirectTo = (p: number) => {
		const search = new URLSearchParams(url.searchParams)
		search.set("p", p.toString())
		redirect(303, `${url.pathname}?${search.toString()}`)
	}
	const pageQ = url.searchParams.get("p") || "1"
	const parsed = Math.round(Number(pageQ))
	const page = pageNumber(pageQ)
	if (page !== parsed) redirectTo(page)

	function checkPages(pages: number) {
		const last = lastPage(pages)
		if (page <= last) return
		redirectTo(last)
	}

	return { checkPages, page }
}

export default pageQuery
