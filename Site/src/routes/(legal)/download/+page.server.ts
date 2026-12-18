import { launcherPlatform } from "#lib/launcher.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = ({ request }) => ({
	platform: launcherPlatform(request.headers.get("user-agent")),
})
