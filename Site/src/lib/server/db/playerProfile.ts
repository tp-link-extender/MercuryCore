import { createHash } from "node:crypto"
import { InvalidStoreRequestError } from "../dataStore.ts"
import { numericUserId } from "../numericUserId.ts"
import { profileXML, withLoadMarker } from "../playerProfile.ts"
import { isTicket } from "../ticketList.ts"
import profile from "./dataStores/profile.surql"
import { joinSessionOf } from "./playing.ts"
import { dbQuery, txValue } from "./query.ts"

type Result = { data: string } | { error: string }

export async function playerProfile(
	id: number,
	launch: string,
	ticket: string | null,
	query: URLSearchParams,
	bytes: Uint8Array,
	loading: boolean
): Promise<Response> {
	const player = query.get("userId") ?? ""
	const sequence = query.get("sequence") ?? ""
	if (
		query.size !== 3 ||
		!isTicket(ticket) ||
		!/^[1-9]\d{0,9}$/.test(player) ||
		Number(player) > 2147483647 ||
		(loading
			? sequence !== "0" || bytes.length !== 0
			: !/^[1-9]\d{0,8}$/.test(sequence))
	)
		throw new InvalidStoreRequestError()
	const denied = () =>
		new Response(null, {
			headers: { "Cache-Control": "no-store" },
			status: 403,
		})
	const account = loading ? (await joinSessionOf(ticket))?.userId : null
	if (loading && (!account || numericUserId(account) !== Number(player)))
		return denied()
	const result = txValue(
		await dbQuery<Result[]>(profile, {
			account,
			id,
			launch,
			player: Number(player),
			sequence: Number(sequence),
			sessionHash: createHash("sha256")
				.update(`${launch}:${ticket}`)
				.digest("hex"),
			ticket,
			xml: loading ? null : profileXML(bytes),
		})
	)
	if (!result) throw new Error("Missing player profile result")
	if ("error" in result) return denied()
	return new Response(
		loading ? withLoadMarker(result.data) : "<Table></Table>",
		{
			headers: {
				"Cache-Control": "no-store",
				"Content-Type": "text/xml; charset=utf-8",
			},
		}
	)
}
