import { error } from "@sveltejs/kit"
import { authorise } from "#lib/server/auth.ts"
import { pendingThumbnailFile } from "../pendingThumbnail.server.ts"
import type { RequestEvent } from "./$types"

export async function GET({ locals, url }: RequestEvent): Promise<Response> {
	await authorise(locals, 3)
	const file = await pendingThumbnailFile(
		Number(url.searchParams.get("id") ?? Number.NaN),
		url.searchParams.get("version") ?? ""
	)
	if (!file || !(await file.exists())) error(404, "Not Found")
	return new Response(file, {
		headers: { "Cache-Control": "private, no-store" },
	})
}
