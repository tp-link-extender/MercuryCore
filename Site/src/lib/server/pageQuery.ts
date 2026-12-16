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
	// A relative location, so the redirect doesn't depend on knowing the request's origin
	const location = () => `${url.pathname}${url.search}`
	const pageQ = url.searchParams.get("p") || "1"
	const parsed = Math.round(Number(pageQ))
	const page = pageNumber(pageQ)
	if (page !== parsed) {
		url.searchParams.set("p", page.toString())
		redirect(303, location())
	}

	function checkPages(pages: number) {
		const last = lastPage(pages)
		if (page <= last) return
		url.searchParams.set("p", last.toString())
		redirect(303, location())
	}

	return { checkPages, page }
}

export default pageQuery
