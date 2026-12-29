import { type } from "arktype"
import { authorise } from "#lib/server/auth.ts"
import { suggestUsers, type UserSuggestion } from "#lib/server/db/search.ts"
import { ratelimitKey } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent, query } from "$app/server"

export const searchSuggestions = query(
	type("string <= 100"),
	async (value): Promise<UserSuggestion[]> => {
		const { user } = await authorise(getRequestEvent().locals)
		const term = value.trim().toLowerCase()
		if (
			!/^[a-z0-9_]{1,21}$/.test(term) ||
			ratelimitKey("searchSuggestions", user.id, 60, 90)
		)
			return []
		return suggestUsers(Record("user", user.id), term)
	}
)
