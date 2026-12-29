import constantTimeEqual from "#lib/server/constantTimeEqual.ts"
import { placeAccess } from "#lib/server/db/places.ts"
import friendPlayers from "#lib/server/db/playing/friendPlayers.surql"
import { dbQuery, txValue } from "#lib/server/db/query.ts"
import gameFriends from "#lib/server/db/social/gameFriends.surql"
import { previewFor, validCommand } from "#lib/server/gameFriends.ts"
import { ratelimitKey } from "#lib/server/ratelimit.ts"
import { readLimited, TooLargeError } from "#lib/server/readLimited.ts"
import { Record } from "#lib/server/surreal.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

interface Member {
	account: string
	username: string
}
interface Relation {
	account: string
	state: string
	version: string
}

const reply = (text: string, status = 200): Response =>
	new Response(text, {
		headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" },
		status,
	})

export async function POST({ request }: RequestEvent): Promise<Response> {
	let body: unknown
	try {
		body = JSON.parse(
			new TextDecoder().decode(await readLimited(request, 2048))
		)
	} catch (e) {
		if (e instanceof TooLargeError || e instanceof SyntaxError)
			return reply("invalid", 400)
		throw e
	}
	if (!validCommand(body, ORBITER_KEY)) return reply("denied", 403)
	const { action, ticket, target, version, placeId, serverTicket } = body
	if (
		!constantTimeEqual(
			serverTicket,
			(await placeAccess(placeId))?.runtimeTicket
		)
	)
		return reply("denied", 403)
	if (ratelimitKey("friendSync", ticket, 60, 45)) return reply("busy", 429)
	const place = Record("place", placeId)
	const actor = Record("playing", ticket)
	type Snapshot = [
		Member[],
		Relation[],
		Relation[],
		Relation[],
		Relation[],
		string,
	]
	const [, snapshot] = await dbQuery<[null, Snapshot | undefined]>(
		friendPlayers,
		{ actor, place, serverTicket }
	)
	if (!snapshot) return reply("denied", 403)
	const [members, sent, incoming, outbound, inbound, account] = snapshot
	if (!account || !members?.some(m => m.account === account))
		return reply("denied", 403)
	if (action !== "sync") {
		if (
			ratelimitKey("friendChange", account, 60, 30) ||
			(action === "send" &&
				ratelimitKey("friendRequest", account, 600, 30))
		)
			return reply("busy")
		const result = await dbQuery<string[]>(gameFriends, {
			action,
			actor,
			place,
			serverTicket,
			target: Record("playing", target),
			version,
		})
		return reply(txValue(result) ?? "denied")
	}

	const relations = new Map(
		[...sent, ...incoming, ...outbound, ...inbound].map(r => [r.account, r])
	)
	const rows = ["ok"]
	for (const member of members) {
		const edge = relations.get(member.account)
		rows.push(
			[
				member.username,
				edge?.state ?? "none",
				edge?.version ?? "-",
				previewFor(member.account),
			].join(" ")
		)
	}
	return reply(rows.join("\n"))
}
