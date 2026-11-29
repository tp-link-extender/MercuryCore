import pageQuery from "#lib/server/pageQuery.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ url }: PageServerLoadEvent) {
	// The tab, and so the asset type, is chosen in the browser, so the server can't know how many pages there are here. It only normalises the page number; the assets and their page count come from the tab's own query.
	pageQuery(url)
}
