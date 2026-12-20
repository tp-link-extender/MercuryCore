import { error } from "@sveltejs/kit"
import { membershipType } from "#lib/permissionLevels.ts"
import config from "#lib/server/config.ts"
import { luaId, luaName } from "#lib/server/loadscript.ts"
import { buildNamedLoadscript } from "#lib/server/loadscriptFile.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { SignScript } from "#lib/server/sign.ts"
import { studioTest } from "#lib/server/studioTest.ts"
import type { RequestEvent } from "./$types"
import { claimSession } from "./session.ts"

const scriptHeaders = {
	"Cache-Control": "no-store",
	"Content-Type": "text/plain; charset=utf-8",
	"X-Content-Type-Options": "nosniff",
}

export async function GET({ url }: RequestEvent) {
	const clientTicket = url.searchParams.get("ticket")

	if (!clientTicket) {
		const script = await buildNamedLoadscript("join", {
			CHAR_APPEARANCE: "",
			CREATOR_ID: 0,
			MEMBERSHIP_TYPE: luaName("Enum.MembershipType.None"),
			PERMISSION_LEVEL: 0,
			PING_URL: "",
			PLACE_ID: studioTest.placeId,
			SERVER_ADDRESS: studioTest.address,
			SERVER_PORT: studioTest.port,
			USER_ID: studioTest.userId,
			USERNAME: studioTest.username,
		})

		return new Response(await SignScript(script), {
			headers: scriptHeaders,
		})
	}

	const session = await claimSession(clientTicket)
	if (!session) error(400, "Invalid Game Session")
	const { place, serverAddress, serverPort, user } = session

	const charApp = `http://${config.DomainInsecure}/asset/characterfetch/${user.username}?joinTicket=${encodeURIComponent(clientTicket)}`
	const pingUrl = `http://${config.DomainInsecure}/game/clientpresence?ticket=${clientTicket}`
	const script = await buildNamedLoadscript("join", {
		CHAR_APPEARANCE: charApp,
		CREATOR_ID: 0, // todo: the place's creator
		MEMBERSHIP_TYPE: luaName(membershipType(user.permissionLevel)),
		PERMISSION_LEVEL: user.permissionLevel,
		PING_URL: pingUrl,
		PLACE_ID: luaId(place.id),
		SERVER_ADDRESS: serverAddress,
		SERVER_PORT: serverPort,
		USER_ID: numericUserId(user.id),
		USERNAME: user.username,
	})

	return new Response(await SignScript(script), { headers: scriptHeaders })
}
