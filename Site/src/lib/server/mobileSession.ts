import type { RequestEvent } from "@sveltejs/kit"
import { balance } from "economy/api"
import { User } from "economy/types"
import config from "#lib/server/config.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"

export const mobileReply = (payload: object, status = 200): Response =>
	Response.json(payload, {
		headers: { "cache-control": "private, no-store" },
		status,
	})

export const mobilePost = ({
	request,
	url,
}: Pick<RequestEvent, "request" | "url">): boolean =>
	request.headers.get("origin") === url.origin &&
	request.headers.get("content-type")?.split(";")[0]?.trim() ===
		"application/x-www-form-urlencoded"

export function mobileUser({
	session,
	user,
	moderated,
}: App.Locals): Response | SessionUser {
	if (!session || !user) return mobileReply({ Status: "Unauthorized" }, 401)
	if (moderated) return mobileReply({ Status: "AccountNotApproved" }, 403)
	return user
}

interface MobileUserInfo {
	IsAnyBuildersClubMember: boolean
	RobuxBalance: number
	ThumbnailUrl: string
	TicketsBalance: number
	UserID: number
	UserName: string
}

export async function mobileUserInfo(
	f: RequestEvent["fetch"],
	id: string,
	username: string
): Promise<MobileUserInfo> {
	const amount = await balance(f, new User(id))
	// The 2016 client reads signed 32-bit balances. Mercury has one currency and no Builders Club.
	return {
		IsAnyBuildersClubMember: false,
		RobuxBalance: amount.ok
			? Math.min(Number(amount.value), 2147483647)
			: 0,
		ThumbnailUrl: `https://${config.Domain}/api/avatar/${encodeURIComponent(username)}`,
		TicketsBalance: 0,
		UserID: numericUserId(id),
		UserName: username,
	}
}
