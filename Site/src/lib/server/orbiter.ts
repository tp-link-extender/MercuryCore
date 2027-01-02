import config from "#lib/server/config.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { ReturnErr, ReturnValue } from "./economy"

interface Gameserver {
	pid: number
	startTime: number
	status?: number
}

type GameserverId = [number, Gameserver]

const bearer = (): { Authorization: string } => ({
	Authorization: `Bearer ${ORBITER_KEY}`,
})

// Listing and closing local gameservers should not stall a page or a completed publication.
const gameserverTimeout = 5e3
// Allow the Orbiter's 30-second drain to finish within the 60-second purge reservation.
const drainTimeout = 35e3

/**
 * The message in an Orbiter error response: its JSON `error` field, or the raw body if it isn't JSON.
 * @param res The failed response.
 */
export async function errorMessage(res: Response): Promise<string> {
	const body = await res.text()
	try {
		const parsed: unknown = JSON.parse(body)
		if (
			parsed &&
			typeof parsed === "object" &&
			"error" in parsed &&
			typeof parsed.error === "string"
		)
			return parsed.error
	} catch {
		return body
	}
	return body
}

/** Whether the Orbiter responds, which every render is submitted through. */
export async function orbiterResponds(
	f: typeof globalThis.fetch
): Promise<boolean> {
	return (await listGameservers(f)).ok
}

export async function listGameservers(
	f: typeof globalThis.fetch
): ReturnValue<GameserverId[]> {
	try {
		const res = await f(`${config.Orbiter.PrivateURL}/gameservers`, {
			headers: bearer(),
			signal: AbortSignal.timeout(gameserverTimeout),
		})
		if (!res.ok) return { ok: false }
		// the gameserver API is trusted and its shape is verified on the other side
		// oxlint-disable-next-line typescript/no-unsafe-assignment
		return { ok: true, value: await res.json() }
	} catch {
		return { ok: false }
	}
}

async function fetchGameserver(
	f: typeof globalThis.fetch,
	path: string,
	method: "PUT" | "DELETE",
	expectedStatus: number,
	timeout = gameserverTimeout
): Promise<ReturnErr> {
	try {
		const res = await f(`${config.Orbiter.PrivateURL}/${path}`, {
			headers: bearer(),
			method,
			signal:
				method === "DELETE" ? AbortSignal.timeout(timeout) : undefined,
		})
		if (!res.ok) return { msg: await errorMessage(res), ok: false }
		if (res.status !== expectedStatus)
			return {
				msg: `Unexpected Orbiter response ${res.status}, expected ${expectedStatus}`,
				ok: false,
			}
	} catch (err) {
		return {
			msg: err instanceof Error ? err.message : String(err),
			ok: false,
		}
	}
	return { ok: true }
}

export const startGameserver = (
	f: typeof globalThis.fetch,
	placeId: number,
	clientVersion: number
) =>
	fetchGameserver(
		f,
		`gameserver/${placeId}?engine=${clientVersion >= 2016 ? "rcc" : "studio"}`,
		"PUT",
		202
	)

export const closeGameserver = (f: typeof globalThis.fetch, placeId: number) =>
	fetchGameserver(f, `gameserver/${placeId}`, "DELETE", 204)

export const drainGameserver = (f: typeof globalThis.fetch, placeId: number) =>
	fetchGameserver(
		f,
		`gameserver/${placeId}/drain`,
		"DELETE",
		204,
		drainTimeout
	)

// The update has already committed, so a shutdown failure must not report a failed save.
export async function closeAfterPlaceUpdate(
	f: typeof globalThis.fetch,
	placeId: number
): Promise<void> {
	const res = await closeGameserver(f, placeId)
	if (!res.ok)
		console.error(
			"Failed to close active server for place",
			placeId,
			res.msg
		)
}

/**
 * Sends a render loadscript to the Orbiter. Resolves once the Orbiter has accepted it.
 * @param f The fetch to use.
 * @param renderId The id of the render record, which the Orbiter reports back with.
 * @param script The render loadscript, with its ping URL filled in.
 */
export async function submitRender(
	f: typeof globalThis.fetch,
	renderId: string,
	script: string
): Promise<void> {
	const res = await f(`${config.Orbiter.PrivateURL}/render/${renderId}`, {
		body: script,
		headers: bearer(),
		method: "POST",
	})
	if (!res.ok)
		throw new Error(
			`Orbiter refused render ${renderId}: ${await errorMessage(res)}`
		)
}

export async function revokePlayer(notice: {
	connection: string
	launchHash: string
	placeId: number
	session: string
}): Promise<boolean> {
	const response = await fetch(`${config.Orbiter.PrivateURL}/revoke`, {
		body: JSON.stringify(notice),
		headers: { ...bearer(), "Content-Type": "application/json" },
		method: "POST",
		redirect: "error",
		signal: AbortSignal.timeout(3000),
	})
	return response.status === 204
}
