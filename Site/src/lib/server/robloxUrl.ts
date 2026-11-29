// URLs named by Roblox APIs are fetched by the Site and redirected to by browsers. Only an https URL on one of Roblox's own domains is trusted, so a compromised or tampered response cannot point them somewhere else.

const domains = Object.freeze(["roblox.com", "rbxcdn.com"])

/** Whether a URL from a Roblox API is an https URL on a Roblox domain. */
export function isTrustedRobloxUrl(value: string): boolean {
	let url: URL
	try {
		url = new URL(value)
	} catch {
		return false
	}

	if (url.protocol !== "https:") return false

	return domains.some(
		domain => url.hostname === domain || url.hostname.endsWith(`.${domain}`)
	)
}
