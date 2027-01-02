import { Place } from "economy/types"
import { launcherPlatform } from "#lib/launcher.ts"
import { authorise } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import { activityOf, homeOf } from "#lib/server/db/feed.ts"
import { itemOwner } from "#lib/server/economy.ts"
import { ensureStarterPlace } from "#lib/server/starterPlace.ts"
import { Record } from "#lib/server/surreal.ts"
import type { PageServerLoad } from "./$types"

async function placeOwner(
	fetch: typeof globalThis.fetch,
	id: number
): Promise<string | undefined> {
	const owner = await itemOwner(fetch, new Place(id))
	return owner.ok && !owner.value?.banned ? owner.value?.username : undefined
}

export const load = (async ({ fetch, locals, request, setHeaders, url }) => {
	const { user } = await authorise(locals)
	await ensureStarterPlace(fetch, user)
	const id = Record("user", user.id)
	const oldest = url.searchParams.get("sort") === "oldest"
	const [home, activity] = await Promise.all([
		homeOf(id, user.permissionLevel >= 3, config.Pages.includes("Forum")),
		activityOf(id, oldest),
	])
	if (home.friends.some(friend => friend.note))
		setHeaders({ "cache-control": "private, no-store" })
	const [latest] = home.places
	// The owner is only shown while joining. Keep the dashboard usable if Economy is slow.
	const latestOwner = latest
		? placeOwner(fetch, latest.id).catch(() => undefined)
		: undefined
	return {
		...home,
		...activity,
		latestOwner,
		launcher: launcherPlatform(request.headers.get("user-agent")),
		oldest,
		orbiterURL: config.Orbiter.PublicURL,
		scheme: config.LauncherURI,
	}
}) satisfies PageServerLoad
