import { error } from "@sveltejs/kit"
import { wardrobe } from "economy/api"
import { User } from "economy/types"
import { allowedTypes } from "#lib/character.ts"
import { authorise } from "#lib/server/auth.ts"
import { wardrobeOf } from "#lib/server/db/character.ts"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import { Record } from "#lib/server/surreal.ts"
import type { LayoutServerLoadEvent } from "./$types"

// SvelteKit retains this snapshot while only the appearance or saved outfits are refreshed.
export async function load({ fetch: f, locals }: LayoutServerLoadEvent) {
	const { user } = await authorise(locals)
	const result = await wardrobe(f, new User(user.id))
	if (!result.ok) error(500, economyConnFailedMessage())
	const { Assets, Limited, Packages, Bought } = result.value
	const limited = new Set(Limited)
	const ids = [...Assets, ...Limited]
	const rows = ids.length
		? await wardrobeOf({
				allowedTypes,
				assets: ids.map(id => Record("asset", id)),
				user: Record("user", user.id),
			})
		: []
	const available = new Set(rows.map(item => item.id))
	const packages = new Map<number, number[]>()
	for (const [key, parts] of Object.entries(Packages)) {
		const id = Number(key)
		const contents = parts.filter(child => available.has(child))
		packages.set(id, contents)
		if (Bought[id])
			for (const child of contents)
				Bought[child] = Math.max(Bought[child] ?? 0, Bought[id])
	}
	return {
		inventory: rows.map(item => ({
			...item,
			bought: Bought[item.id],
			limited: limited.has(item.id),
		})),
		packages,
	}
}
