import { error, redirect } from "@sveltejs/kit"
import { assetNameOf } from "#lib/server/db/catalog.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ params }: PageServerLoadEvent) {
	const { id } = params
	const asset = await assetNameOf(Number(id))
	if (!asset) error(404, "Not Found")

	// The name is not used here: a pending or moderated asset must not have its name revealed in a Location header. The named page sends visible assets on to their real slug, and hides the rest from anyone who may not see them
	redirect(302, `/catalog/${id}/asset`)
}
