import { readLimited, TooLargeError } from "./readLimited.ts"

const ticketRegex = /^[A-Za-z0-9_-]{1,64}$/
const maxTickets = 200
const maxBytes = 16_384 // 200 tickets of the longest length take under 14 kB

/** Whether a value has the form of a play ticket. */
export const isTicket = (value: unknown): value is string =>
	typeof value === "string" && ticketRegex.test(value)

/** Reads the JSON array of play tickets which a gameserver sends. Returns null if it's malformed or too long. */
export async function readTickets(request: Request): Promise<string[] | null> {
	try {
		const body = await readLimited(request, maxBytes)
		const tickets: unknown = JSON.parse(new TextDecoder().decode(body))
		if (
			!Array.isArray(tickets) ||
			tickets.length > maxTickets ||
			!tickets.every(isTicket)
		)
			return null
		return tickets
	} catch (err) {
		if (err instanceof TooLargeError || err instanceof SyntaxError)
			return null
		throw err
	}
}
