import { onDestroy } from "svelte"
import { afterNavigate, beforeNavigate, goto } from "$app/navigation"
import { page } from "$app/state"
import { SearchNavigation } from "./searchNavigation.ts"

interface SearchControls {
	schedule(submit: () => void, delay?: number): void
	submit(value: string, target?: string): void
}

/** Keep edits made during a search, and restore server filters on other navigations. */
export function useSearchNavigation(restore: () => void): SearchControls {
	const search = new SearchNavigation()
	beforeNavigate(({ type, to }) => {
		if (!search.isSearch(type, to?.url)) search.cancel()
	})
	afterNavigate(({ type, to }) => {
		if (search.isSearch(type, to?.url)) return
		search.cancel()
		restore()
	})
	onDestroy(() => search.cancel())

	return {
		schedule: search.schedule.bind(search),
		submit(value: string, target?: string): void {
			search
				.submit(
					page.url.href,
					value,
					url => goto(url, { replace: true, reset: false }),
					target
				)
				.catch(error => console.error("Could not update search", error))
		},
	}
}
