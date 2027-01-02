// Query parameters that act as credentials, so they mustn't end up in logs
const secretParams =
	/([?&])(session|ticket|joinTicket|serverTicket|privateTicket|privateServer|insertTicket|studioProof|downloadTicket)=[^&#]*/gi

// Control characters, including the C1 range and the Unicode line separators
const unprintable = /[\p{Cc}\u2028\u2029]/u

/**
 * Decodes a path for the logs. A path is left encoded if decoding fails, as with /%FF, or gives control characters, which could forge log lines or send escape sequences to the terminal showing them.
 */
export function readablePath(pathname: string): string {
	try {
		const decoded = decodeURI(pathname)
		return unprintable.test(decoded) ? pathname : decoded
	} catch {
		return pathname
	}
}

export const redactSearch = (search: string): string =>
	search.replaceAll(secretParams, "$1$2=[redacted]")
