import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { categoryNameOf } from "#lib/server/db/forums.ts"
import exclude from "#lib/server/exclude.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ url }: PageServerLoadEvent) {
	exclude("Forum")
	const categoryParam = url.searchParams.get("category")
	if (!categoryParam) error(400, m.social_missing_category())

	const categoryName = await categoryNameOf(categoryParam)
	if (!categoryName) error(404, m.social_category_not_found())

	return {
		categoryName,
	}
}
