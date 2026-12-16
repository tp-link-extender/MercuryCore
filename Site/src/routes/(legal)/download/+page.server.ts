import { launcherPlatform } from "#lib/launcher.ts"
import type { PageServerLoadEvent } from "./$types"

export function load({ request }: PageServerLoadEvent) {
	return { platform: launcherPlatform(request.headers.get("user-agent")) }
}
