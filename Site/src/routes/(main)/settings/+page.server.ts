import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import { profileOf } from "#lib/server/db/accounts.ts"
import type { PageServerLoadEvent } from "./$types"

const themeNames = config.Themes.map(t => t.Name)

export async function load({ locals }: PageServerLoadEvent) {
	const { user } = await authorise(locals)
	const profile = await profileOf(user.id)
	if (!profile) error(404, m.account_user_not_found())

	return { profile, themes: themeNames }
}
