import { issueConfig } from "#lib/server/db/playing.ts"
import { isTicket } from "#lib/server/ticketList.ts"

/** Only the Launcher talks to the public relay. The Client sees the local UDP endpoint. */
export async function claimSession(
	sessionId: string,
	siteUrl: string,
	year: 2013 | 2016
) {
	if (!isTicket(sessionId)) return null
	const session = await issueConfig(sessionId, year)
	if (!session) return null
	const appearance = new URL(
		`${siteUrl}/asset/characterfetch/${session.user.username}`
	)
	// Studio can read the source port but cannot reliably read the peer address.
	if (year === 2013) appearance.searchParams.set("session", session.session)
	return {
		...session,
		appearanceUrl: appearance.href,
		pingUrl: "",
		serverAddress: "127.0.0.1",
		serverPort: session.clientPort,
	}
}
