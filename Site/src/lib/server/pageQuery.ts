import { redirect } from "@sveltejs/kit"
import { pageNumber } from "#lib/pageNumber.ts"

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
		if (page <= pages) return
		url.searchParams.set("p", pages.toString())
		redirect(303, location())
	}

	return { checkPages, page }
}

export default pageQuery
