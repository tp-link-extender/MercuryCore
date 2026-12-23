// TODO: Possibly move this to the database instead of server state

import { isIPv6 } from "node:net"
import { fail } from "@sveltejs/kit"
import type { Issues } from "#lib/validate.ts"
import { FixedWindow } from "./fixedWindow"

const windows = new FixedWindow()

const msg = "Too many requests"

/**
 * Gives the network an address belongs to, for counting requests by.
 * An IPv6 client is normally given a whole /64, so counting single addresses would let one client avoid every limit by changing address. IPv4 addresses, including IPv6-mapped ones, are counted whole.
 */
export function addressNetwork(address: string): string {
	// A scoped address, such as fe80::1%eth0, isn't valid in a URL
	if (!isIPv6(address) || address.includes("%")) return address

	// URL normalises every way of writing the same address
	const normal = new URL(`http://[${address}]`).hostname.slice(1, -1)
	if (normal.startsWith("::ffff:")) return normal

	const [head, tail] = normal.split("::")
	const groups = head ? head.split(":") : []
	const after = tail ? tail.split(":") : []
	if (tail !== undefined)
		while (groups.length + after.length < 8) groups.push("0")
	return `${[...groups, ...after].slice(0, 4).join(":")}::/64`
}

// Fails closed: when the address can't be determined (for example ADDRESS_HEADER is set but the request didn't come through the proxy), such requests share one bucket instead of going unlimited
export const clientAddress = (getClientAddress: () => string) => {
	try {
		return addressNetwork(getClientAddress())
	} catch {
		return "unknown"
	}
}

/**
 * Counts a request under a key chosen by the caller, such as a username, instead of the client's address.
 * @param category The category to ratelimit by.
 * @param key What to count requests by within the category.
 * @param timeWindow The length of the time window in seconds.
 * @param maxRequests The maximum number of requests allowed in the time window.
 * @returns Whether the request is over the limit.
 */
function hit(
	category: string,
	key: string,
	timeWindow: number,
	maxRequests = 1
) {
	if (windows.hit(`${key}\0${category}`, timeWindow * 1000, maxRequests))
		return false

	console.log(`Ratelimited ${category}`)
	return true
}

export const tooManyRequests = msg

/** Clears a key's count, for callers that reset a limit after a success. */
export function resetLimit(category: string, key: string): void {
	windows.reset(`${key}\0${category}`)
}

/** Whether a request is over the limit, for callers that report the failure themselves.
 * @param category The category to ratelimit by.
 * @param getClientAddress The client's IP address, set by the adapter.
 * @param timeWindow The length of the time window in seconds.
 * @param maxRequests The maximum number of requests allowed in the time window.
 */
export function ratelimited(
	category: string,
	getClientAddress: () => string,
	timeWindow: number,
	maxRequests = 1
) {
	return hit(
		category,
		clientAddress(getClientAddress),
		timeWindow,
		maxRequests
	)
}

/** Allows for a function to be ratelimited by a category, and returns a 429 failure if too many requests are sent.
 * @param category The category to ratelimit by.
 * @param getClientAddress The client's IP address, set by the adapter. Behind a proxy this relies on ADDRESS_HEADER and XFF_DEPTH being set.
 * @param timeWindow The length of the time window in seconds. It starts at the first request, and the count resets when it ends.
 * @param maxRequests The maximum number of requests allowed in the time window.
 * @returns A failure with a "Too many requests" message, if the ratelimit is exceeded.
 * @example
 *	const limit = ratelimit("comment", getClientAddress, 5)
 *	if (limit) return limit
 */
export function ratelimit(
	category: string,
	getClientAddress: () => string,
	timeWindow: number,
	maxRequests = 1
) {
	if (hit(category, clientAddress(getClientAddress), timeWindow, maxRequests))
		return fail(429, { msg })
}

/** Like `ratelimit`, but counts requests under a key chosen by the caller, such as a username, instead of the client's address.
 * @param category The category to ratelimit by.
 * @param key What to count requests by within the category.
 * @param timeWindow The length of the time window in seconds.
 * @param maxRequests The maximum number of requests allowed in the time window.
 * @returns A failure with a "Too many requests" message, if the ratelimit is exceeded.
 */
export function ratelimitKey(
	category: string,
	key: string,
	timeWindow: number,
	maxRequests = 1
) {
	if (hit(category, key, timeWindow, maxRequests)) return fail(429, { msg })
}

/** Allows for a remote form function to be ratelimited by a category, and returns a 429 issue if too many requests are sent.
 * @param issues The issues callback passed to a remote form function.
 * @param category The category to ratelimit by.
 * @param getClientAddress The client's IP address, set by the adapter. Behind a proxy this relies on ADDRESS_HEADER and XFF_DEPTH being set.
 * @param timeWindow The length of the time window in seconds. It starts at the first request, and the count resets when it ends.
 * @param maxRequests The maximum number of requests allowed in the time window.
 * @returns An issue with a "Too many requests" message, if the ratelimit is exceeded.
 * @example
 *	const limit = ratelimitRemote(issues, "comment", getClientAddress, 5)
 *	if (limit) return limit
 */
export function ratelimitRemote(
	issues: Issues,
	category: string,
	getClientAddress: () => string,
	timeWindow: number,
	maxRequests = 1
) {
	if (hit(category, clientAddress(getClientAddress), timeWindow, maxRequests))
		return issues(msg)
}

/** Like `ratelimitRemote`, but counts requests under a key chosen by the caller, such as a username, instead of the client's address.
 * @param issues The issues callback passed to a remote form function.
 * @param category The category to ratelimit by.
 * @param key What to count requests by within the category.
 * @param timeWindow The length of the time window in seconds.
 * @param maxRequests The maximum number of requests allowed in the time window.
 */
export function ratelimitRemoteKey(
	issues: Issues,
	category: string,
	key: string,
	timeWindow: number,
	maxRequests = 1
) {
	if (hit(category, key, timeWindow, maxRequests)) return issues(msg)
}
