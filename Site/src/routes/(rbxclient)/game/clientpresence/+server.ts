import { error } from "@sveltejs/kit"
import { pingClient } from "#lib/server/db/playing.ts"
import type { RequestEvent } from "./$types"

export async function GET({ url }: RequestEvent) {
	const ticket = url.searchParams.get("ticket")
	if (!ticket) error(400, "Invalid Request")
	if (!(await pingClient(ticket))) error(400, "Ticket not found")

	return new Response("OK", {
		headers: {
			"Cache-Control": "no-cache",
			Pragma: "no-cache",
		},
	})
}
