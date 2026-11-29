import { error, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { authorise } from "#lib/server/auth.ts"
import { categoryPage } from "#lib/server/db/forums.ts"
import exclude from "#lib/server/exclude.ts"
import { Record } from "#lib/server/surreal.ts"
import { getRequestEvent, query } from "$app/server"

const schema = type("string")

export const getCategory = query(schema, async name => {
	exclude("Forum")

	const { locals, url } = getRequestEvent()
	const { user } = await authorise(locals)

	const pageQ = url.searchParams.get("p") || "1"
	const parsed = Math.round(Number(pageQ))
	// Values such as "1e309" (Infinity) would reach the database as the START offset, so they are sent to the first page
	const page = Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : 1
	// The category name comes from the path, so it is re-encoded rather than copied into a header
	const categoryUrl = `/forum/${encodeURIComponent(name)}`
	if (page !== parsed) redirect(303, `${categoryUrl}?p=1`)

	const { category, pages } = await categoryPage(
		name,
		page,
		Record("user", user.id)
	)
	if (!category) error(404, "Not Found")
	if (page > pages) redirect(303, `${categoryUrl}?p=${pages}`)

	return { ...category, pages }
})
