import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import config, { type OptionalPage } from "#lib/server/config.ts"

// This is the kind of thing that hooks don't work well for
const exclude = (page: OptionalPage) => {
	if (!config.Pages.includes(page)) error(404, m.server_not_found())
}

export default exclude
