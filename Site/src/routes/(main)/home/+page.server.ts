import { launcherPlatform } from "#lib/launcher.ts"
import { authorise } from "#lib/server/auth.ts"
import config from "#lib/server/config.ts"
import { activityOf, homeOf } from "#lib/server/db/feed.ts"
import { Record } from "#lib/server/surreal.ts"
import type { PageServerLoad } from "./$types"

export const load = (async ({ locals, request, url }) => {
	const { user } = await authorise(locals)
	const id = Record("user", user.id)
	const oldest = url.searchParams.get("sort") === "oldest"
	const [home, activity] = await Promise.all([
		homeOf(id, user.permissionLevel >= 3, config.Pages.includes("Forum")),
		activityOf(id, oldest),
	])
	return {
		...home,
		...activity,
		launcher: launcherPlatform(request.headers.get("user-agent")),
		oldest,
		orbiterURL: config.Orbiter.PublicURL,
		scheme: config.LauncherURI,
	}
}) satisfies PageServerLoad
