import { error } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { avatarOf, bodyColoursOf } from "#lib/server/db/appearance.ts"
import { equipmentOf } from "#lib/server/db/character.ts"
import { outfitsOf } from "#lib/server/db/outfits.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ locals, depends }: PageServerLoadEvent) {
	depends("app:character")
	const { user } = await authorise(locals)
	const [bodyColours, avatar, outfits, equipment] = await Promise.all([
		bodyColoursOf(user.username),
		avatarOf(user.username),
		outfitsOf(user.id),
		equipmentOf(user.id),
	])
	if (!bodyColours || !avatar) error(404, m.asset_user_not_found())
	return { avatar, bodyColours, equipment, outfits }
}
