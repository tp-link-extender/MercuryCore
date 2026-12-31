import { error } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import config from "#lib/server/config.ts"
import type { RequestEvent } from "./$types"

export function GET({ url }: RequestEvent) {
	const ids = url.searchParams.getAll("id")
	if (!ids.length || ids.length > 32 || !ids.every(id => assetRegex.test(id)))
		error(400, "Invalid asset list")

	const username = url.searchParams.get("username")
	const colours = username ? `username=${encodeURIComponent(username)}` : ""
	const res = [
		`http://${config.DomainInsecure}/asset/bodycolors.ashx?${colours}`,
		...ids.map(id => `https://${config.Domain}/asset?id=${id}`),
	].join(";")
	return new Response(res, {
		headers: {
			"Cache-Control": "no-cache",
			Pragma: "no-cache",
		},
	})
}
