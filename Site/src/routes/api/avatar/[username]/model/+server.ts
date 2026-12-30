import { error, type RequestEvent } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { visibleAvatarOf } from "#lib/server/db/appearance.ts"
import { avatarPath } from "#lib/server/images.ts"

export async function GET({
	locals,
	params,
	request,
	url,
}: RequestEvent): Promise<Response> {
	const { user } = await authorise(locals)
	if (!params.username) error(404)
	const avatar = await visibleAvatarOf(
		params.username,
		user.permissionLevel >= 3
	)
	if (
		!avatar?.model ||
		!avatar.version ||
		avatar.version !== url.searchParams.get("v")
	)
		error(404)
	const file = Bun.file(`${avatarPath(avatar.account, avatar.version)}.glb`)
	if (!(await file.exists())) error(404)
	const headers = {
		"Cache-Control": "private, no-cache",
		ETag: `"${avatar.version}"`,
	}
	if (request.headers.get("if-none-match") === headers.ETag)
		return new Response(null, { headers, status: 304 })
	return new Response(file, {
		headers: {
			...headers,
			"Content-Type": "model/gltf-binary",
			"X-Content-Type-Options": "nosniff",
		},
	})
}
