import { readFilters, toolboxLink } from "../../../studio/toolbox/browse.ts"
import type { RequestEvent } from "./$types"

// The stock 2013 dock opens this address. Carry over only the search term.
export function GET({ url }: Pick<RequestEvent, "url">): Response {
	const target = new URL("/studio/toolbox?studio=2013", url)
	const search = url.searchParams.get("searchset")
	if (search) {
		target.searchParams.set("q", search)
		target.searchParams.set("tab", "library")
	}
	return new Response(null, {
		headers: {
			"cache-control": "private, no-store",
			location: toolboxLink(readFilters(target)),
		},
		status: 303,
	})
}
