import { redirect } from "@sveltejs/kit"
import type { PageServerLoadEvent } from "./$types"

export function load({ url }: PageServerLoadEvent): never {
	const search = new URLSearchParams(url.searchParams)
	const tab = search.get("tab")
	if (tab === "friends") search.delete("tab")
	else if (tab !== "following" && tab !== "followers")
		search.set("tab", "requests")

	const query = search.toString()
	redirect(308, query ? `/friends?${query}` : "/friends")
}
