import config from "#lib/server/config.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import type { RequestEvent } from "./$types"

export const GET = ({ request }: RequestEvent) =>
	imageResponse(request, Bun.file(`../Assets/${config.Branding.Icon}`), {
		maxAge: 300,
	})
