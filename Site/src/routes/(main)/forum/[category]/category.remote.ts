import { error, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { pageNumber } from "#lib/pageNumber.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { categoryPage } from "#lib/server/db/forums.ts"
import exclude from "#lib/server/exclude.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent, query } from "$app/server"

// The page number is passed in, because a remote query can't read the request's URL
const schema = type({ name: "string", page: "string" })

export const getCategory = query(schema, async ({ name, page: pageQ }) => {
	exclude("Forum")

	const { locals } = getRequestEvent()
	const { user } = await authorise(locals)

	const parsed = Math.round(Number(pageQ))
	const page = pageNumber(pageQ)
	// The category name comes from the path, so it is re-encoded rather than copied into a header
	const categoryUrl = `/forum/${encodeURIComponent(name)}`
	if (page !== parsed) redirect(303, `${categoryUrl}?p=1`)

	const { category, pages } = await categoryPage(
		name,
		page,
		Record("user", user.id)
	)
	if (!category) error(404, m.social_not_found())
	if (page > pages) redirect(303, `${categoryUrl}?p=${pages}`)

	return { ...category, pages }
})
