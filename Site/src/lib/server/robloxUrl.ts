// URLs named by Roblox APIs are fetched by the Site and redirected to by browsers. Only an https URL on one of Roblox's own domains is trusted, so a compromised or tampered response cannot point them somewhere else.

const domains = Object.freeze(["roblox.com", "rbxcdn.com"])
const redirectStatuses = new Set([301, 302, 303, 307, 308])
const maxRedirects = 5

/** Whether a URL from a Roblox API is an https URL on a Roblox domain. */
export function isTrustedRobloxUrl(value: string): boolean {
	let url: URL
	try {
		url = new URL(value)
	} catch {
		return false
	}

	if (url.protocol !== "https:" || url.username || url.password || url.port)
		return false

	return domains.some(
		domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`)
	)
}

/** Fetches a Roblox URL without following redirects outside the trusted domain allowlist. */
export async function fetchTrustedRobloxUrl(
	fetcher: typeof fetch,
	value: string
): Promise<Response> {
	if (!isTrustedRobloxUrl(value))
		throw new TypeError("URL is not on a trusted Roblox domain")
	let url = new URL(value)

	for (let redirects = 0; ; redirects++) {
		const response = await fetcher(url, { redirect: "manual" })
		if (!redirectStatuses.has(response.status)) return response

		const location = response.headers.get("Location")
		if (!location) return response

		if (redirects >= maxRedirects) {
			await response.body?.cancel()
			throw new Error("Too many redirects from a Roblox URL")
		}

		let next: URL
		try {
			next = new URL(location, url)
		} catch {
			await response.body?.cancel()
			throw new Error("Roblox URL redirected to an invalid URL")
		}

		await response.body?.cancel()
		if (!isTrustedRobloxUrl(next.href))
			throw new Error("Roblox URL redirected outside the trusted domains")

		url = next
	}
}
