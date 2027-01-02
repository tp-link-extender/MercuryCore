import { error } from "@sveltejs/kit"
import { membershipType } from "#lib/permissionLevels.ts"
import config from "#lib/server/config.ts"
import { friendProof } from "#lib/server/gameFriends.ts"
import { luaId, luaName } from "#lib/server/loadscript.ts"
import { buildNamedLoadscript } from "#lib/server/loadscriptFile.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { signedScriptResponse } from "#lib/server/sign.ts"
import { studioTest } from "#lib/server/studioTest.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"
import { claimSession } from "./session.ts"

export async function GET({ url }: RequestEvent) {
	if (url.searchParams.has("ticket"))
		error(426, "Update the Mercury Launcher")
	const clientTicket = url.searchParams.get("session")

	if (!clientTicket) {
		const script = await buildNamedLoadscript("join", {
			CHAR_APPEARANCE: "",
			CREATOR_ID: 0,
			FRIEND_PROOF: "",
			MEMBERSHIP_TYPE: luaName("Enum.MembershipType.None"),
			PERMISSION_LEVEL: 0,
			PING_URL: "",
			PLACE_ID: studioTest.placeId,
			SERVER_ADDRESS: studioTest.address,
			SERVER_PORT: studioTest.port,
			USER_ID: studioTest.userId,
			USERNAME: studioTest.username,
		})

		return signedScriptResponse(script)
	}

	const session = await claimSession(
		clientTicket,
		`https://${config.Domain}`,
		2013
	)
	if (!session) error(400, "Invalid Game Session")
	const { appearanceUrl, pingUrl, place, serverAddress, serverPort, user } =
		session

	const script = await buildNamedLoadscript("join", {
		CHAR_APPEARANCE: appearanceUrl,
		CREATOR_ID: 0, // todo: the place's creator
		FRIEND_PROOF: friendProof(session.session, ORBITER_KEY),
		MEMBERSHIP_TYPE: luaName(membershipType(user.permissionLevel)),
		PERMISSION_LEVEL: user.permissionLevel,
		PING_URL: pingUrl,
		PLACE_ID: luaId(place.id),
		SERVER_ADDRESS: serverAddress,
		SERVER_PORT: serverPort,
		USER_ID: numericUserId(user.id),
		USERNAME: user.username,
	})

	return signedScriptResponse(script)
}
