import { error } from "@sveltejs/kit"
import { isMobileRequest } from "#lib/launcher.ts"
import config from "#lib/server/config.ts"
import {
	claimPlayingSession,
	type PlayingSession,
} from "#lib/server/db/playing.ts"
import idToPort, { proxyOffset } from "#lib/server/idToPort.ts"

interface ServerAddress {
	serverAddress: string
	serverPort: number
}

interface ClientUrls {
	/** Carries the ticket too, as this is how the gameserver gets it to check the player. */
	appearanceUrl: string
	pingUrl: string
}

function serverInfo(place: PlayingSession["place"]): ServerAddress {
	const url = new URL(config.Orbiter.PublicURL)
	return {
		serverAddress: url.hostname, // no scheme, the address doesn't usually have a path anyway
		serverPort: idToPort(place.id) + proxyOffset, // select the proxy port rather than the port of the server itself
	}
}

const clientUrls = (
	siteUrl: string,
	username: string,
	ticket: string
): ClientUrls => ({
	appearanceUrl: `${siteUrl}/asset/characterfetch/${username}?joinTicket=${encodeURIComponent(ticket)}`,
	pingUrl: `${siteUrl}/game/clientpresence?ticket=${ticket}`,
})

/**
 * Claims a client ticket, which works once and only shortly after it's created, and returns the session with the address to connect to. Private places are checked when the ticket is created, so the ticket alone is enough here.
 * @param siteUrl The address the client reaches the Site at, without a trailing slash.
 */
export async function claimSession(
	clientTicket: string,
	siteUrl: string,
	request: Request
): Promise<(PlayingSession & ServerAddress & ClientUrls) | null> {
	const session = await claimPlayingSession(
		clientTicket,
		isMobileRequest(request)
	)
	if (!session) return null
	if (session === "full") error(403, "This server is full")

	return {
		...session,
		...serverInfo(session.place),
		...clientUrls(siteUrl, session.user.username, clientTicket),
	}
}
