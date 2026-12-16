import config from "#lib/server/config.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import type { RequestEvent } from "./$types"

// TODO: imports would be nice
export const GET = ({ request }: RequestEvent) =>
	imageResponse(request, Bun.file(`../Assets/${config.Branding.Favicon}`), {
		maxAge: 300,
	})
