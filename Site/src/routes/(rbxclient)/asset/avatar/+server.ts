import avatar from "#lib/server/db/playing/avatar.surql"
import { dbQueryOne } from "#lib/server/db/query.ts"
import { previewAccount } from "#lib/server/gameFriends.ts"
import { imageResponse } from "#lib/server/imageResponse.ts"
import { Record } from "#lib/server/surreal.ts"
import type { RequestEvent } from "./$types"

/** The legacy image loader has no browser session. Require a short-lived image reference from an authenticated roster and recheck visibility. */
export async function GET({ request, url }: RequestEvent): Promise<Response> {
	const account = previewAccount(url.searchParams.get("image") ?? "")
	const fallback = Bun.file("static/dots.png")
	if (!account) return imageResponse(request, fallback)
	const id = await dbQueryOne<string>(avatar, {
		account: Record("user", account),
	})
	if (!id) return imageResponse(request, fallback)
	const head = Bun.file(`../data/avatars/${id}-head.png`)
	const body = Bun.file(`../data/avatars/${id}-body.png`)
	const [preferred, other] =
		url.searchParams.get("shot") === "body" ? [body, head] : [head, body]
	if (await preferred.exists()) return imageResponse(request, preferred)
	return imageResponse(request, (await other.exists()) ? other : fallback)
}
