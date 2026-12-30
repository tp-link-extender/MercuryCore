import { isMobileRequest } from "#lib/launcher.ts"
import { authorise } from "#lib/server/auth.ts"
import type { LayoutServerLoadEvent } from "./$types"

// Most pages on the site require a user to be logged in.
// No risk of data leakage to unauthenticated users here as a redirect is performed.
export async function load({ locals, request }: LayoutServerLoadEvent) {
	const { user } = await authorise(locals)
	return { mobileDevice: isMobileRequest(request), user }
}
