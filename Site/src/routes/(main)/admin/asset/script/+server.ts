import { error } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import { pendingScriptSource } from "../pendingScript.server.ts"
import type { RequestEvent } from "./$types"

export async function GET({ locals, url }: RequestEvent): Promise<Response> {
	await authorise(locals, 3)
	const id = url.searchParams.get("id")
	const version = url.searchParams.get("version")
	if (!id || !assetRegex.test(id) || !version) error(404, "Not Found")
	const source = await pendingScriptSource(Number(id), version)
	if (source === undefined) error(404, "Not Found")
	return Response.json(source, {
		headers: {
			"Cache-Control": "private, no-store",
			"Cross-Origin-Resource-Policy": "same-origin",
			"X-Content-Type-Options": "nosniff",
		},
	})
}
