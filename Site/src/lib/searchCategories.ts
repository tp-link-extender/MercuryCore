import { lazyLabels } from "#lib/i18n.ts"
import { m } from "#lib/paraglide/messages.js"

// The labels for each search category, shared by the header search dropdown and the search page heading, so they always agree
export const searchCategoryLabels: { [_: string]: string } = lazyLabels({
	assets: m.search_cat_assets,
	groups: m.search_cat_groups,
	library: m.nav_library,
	places: m.search_cat_places,
	users: m.search_cat_users,
})
