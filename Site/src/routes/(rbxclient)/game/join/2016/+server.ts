import { error } from "@sveltejs/kit"
import { Place } from "economy/types"
import { androidJoinStatus } from "#lib/server/androidJoin.ts"
import config from "#lib/server/config.ts"
import { itemOwner } from "#lib/server/economy.ts"
import { friendProof } from "#lib/server/gameFriends.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { SignData } from "#lib/server/sign.ts"
import { studioTest } from "#lib/server/studioTest.ts"
import { ORBITER_KEY } from "$app/env/private"
import { claimSession } from "../session.ts"
import type { RequestEvent } from "./$types"

interface Config {
	CharacterAppearance: string
	CreatorId: number
	FriendProof?: string
	MachineAddress: string
	MembershipType: string
	PingUrl: string
	PlaceId: number
	ServerPort: number
	UniverseId: number
	UserId: number
	UserName: string
}

const makeConfig = (c: Config) => ({
	...c,
	AccountAge: 0,
	BaseUrl: config.Domain,
	BrowserTrackerId: 0,
	ChatStyle: "ClassicAndBubble",
	ClientPort: 0,
	ClientTicket:
		"5/20/2016 1:42:15 PM;NrIIE25IsF2FrEN4ndNMVfz5zeYW5jp1uql+gmz5lShAWUKHE+n3CGaK6V9goXbzw2R/SOy/hQ9OT/y72b7Yoty8z4RVXlDEewn0rOado2wGs2kqzQqjtwMWiwBJi0HZ2HAS8xlX2Tpp1GhEdONem7SVFcqzHsUufPqKySxBBTI=;WUraepy1LfhrnjYgRbn9rQKckP+1AXpMEHAIuFvee6Al8HB+ss7w57REuUhqkIKRgNlKfobF6drSyeHPg/XZfH34/BqkPgQ9vykootvdJKHlPeran+qvGQ2icUqG3EE+/ZUZ3hAHZ5Kc3vsMpx6axbXSJV+mDElM8ej3X9mP/Fo=",
	CookieStoreEnabled: true,
	CookieStoreFirstTimePlayKey: "rbx_evt_ftp",
	CookieStoreFiveMinutePlayKey: "rbx_evt_fmp",
	CreatorTypeEnum: "User",
	DataCenterId: 0,
	FollowUserId: studioTest.userId,
	GameId: "00000000-0000-0000-0000-000000000000",
	GenerateTeleportJoin: false,
	IsRobloxPlace: false,
	IsUnknownOrUnder13: false,
	MeasurementUrl: "",
	// Required by the legacy configuration parser. Presence is renewed by the Orbiter.
	PingInterval: 15,
	ScreenShotInfo: "",
	SeleniumTestMode: false,
	SessionId:
		"084fe2bc-2a6e-423c-bc2a-0ed876f7c274|00000000-0000-0000-0000-000000000000|0|204.236.226.210|8|2016-05-20T18:42:15.3704607Z|0|null|null",
	SuperSafeChat: false,
	UsePortraitMode: false,
	VendorId: 0,
	VideoInfo:
		'<?xml version="1.0"?><entry xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:yt="http://gdata.youtube.com/schemas/2007"><media:group><media:title type="plain"><![CDATA[ROBLOX Place]]></media:title><media:description type="plain"><![CDATA[ For more games visit http://www.roblox.com]]></media:description><media:category scheme="http://gdata.youtube.com/schemas/2007/categories.cat">Games</media:category><media:keywords>ROBLOX, video, free game, online virtual world</media:keywords></media:group></entry>',
	WaitingForCharacterGuid: "16be1dd8-5462-4ca5-a997-0725d997708b",
})

export async function GET({ url, request, fetch: f }: RequestEvent) {
	const status = await androidJoinStatus(
		request.headers.get("user-agent"),
		config.Domain
	)
	if (status === "outdated") error(426, "Update Mercury for Android to play")
	if (status === "unavailable")
		error(503, "Android version check unavailable")

	if (url.searchParams.has("ticket"))
		error(426, "Update the Mercury Launcher")
	const clientTicket = url.searchParams.get("session")

	if (!clientTicket) {
		const joinconfig = makeConfig({
			CharacterAppearance: "",
			CreatorId: 0,
			MachineAddress: studioTest.address,
			MembershipType: "None",
			PingUrl: "",
			PlaceId: studioTest.placeId,
			ServerPort: studioTest.port,
			UniverseId: 0,
			UserId: studioTest.userId,
			UserName: studioTest.username,
		})

		return new Response(await SignData(JSON.stringify(joinconfig)))
	}

	const session = await claimSession(
		clientTicket,
		`https://${config.Domain}`,
		2016
	)
	if (!session) error(400, "Invalid Game Session")
	const { appearanceUrl, pingUrl, place, serverAddress, serverPort, user } =
		session
	const owner = await itemOwner(f, new Place(place.id))

	const joinconfig = makeConfig({
		CharacterAppearance: appearanceUrl,
		CreatorId: owner.ok && owner.value ? numericUserId(owner.value.id) : 0,
		FriendProof: friendProof(session.session, ORBITER_KEY),
		MachineAddress: serverAddress,
		MembershipType: "None",
		PingUrl: pingUrl,
		PlaceId: place.id,
		ServerPort: serverPort,
		UniverseId: place.id, // todo: tho not rly used 4 much atm
		UserId: numericUserId(user.id),
		UserName: user.username,
	})

	return new Response(await SignData(JSON.stringify(joinconfig)), {
		headers: { "Cache-Control": "no-store" },
	})
}
