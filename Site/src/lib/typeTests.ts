import { type } from "arktype"

const usernameRegex = /^[A-Za-z0-9_]*$/ // no + to prevent 2 error messages for an empty string when 1 suffices

export const usernameTest = type("3 <= string <= 21").and(
	type(usernameRegex)
		.describe("containing only alphanumeric characters or underscores")
		.configure({
			problem: "must contain only alphanumeric characters or underscores",
		})
)

// A hostname (RFC 1123 labels) or an IPv4 address. Only these characters can reach the signed join script.
const hostnameRegex =
	/^(?=.{1,100}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/

// All-numeric names like 300.1.1.1 match the hostname pattern, but they would be read as IPv4 addresses
const numericRegex = /^[0-9.]+$/

// Hoisted: constructing this type on every call recompiles it (measured ~80x slower validation)
const ipTest = type("string.ip")

export const isValidServerAddress = (value: string): boolean =>
	ipTest(value) === value ||
	(hostnameRegex.test(value) && !numericRegex.test(value))

export const serverAddressTest = type("string <= 100")
	.narrow(isValidServerAddress)
	.configure({ problem: "must be a valid domain name or IP address" })

export const serverPortTest = type("1024 <= number.integer <= 65535")

export const maxPlayersTest = type("1 <= number.integer <= 100")

/** An id that may arrive as a string or a number, normalised to a string. */
export const idTest = type("string | number").pipe(String)
