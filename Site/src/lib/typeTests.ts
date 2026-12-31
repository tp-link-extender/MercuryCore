import { type } from "arktype"

const usernameRegex = /^[A-Za-z0-9_]*$/ // no + to prevent 2 error messages for an empty string when 1 suffices

export const usernameTest = type("3 <= string <= 21").and(
	type(usernameRegex)
		.describe("containing only alphanumeric characters or underscores")
		.configure({
			problem: "must contain only alphanumeric characters or underscores",
		})
)

export const assetNameTest = type("string <= 50").and(
	type(/\S/).configure({ problem: "must be non-empty" })
)

export const maxPlayersTest = type("1 <= number.integer <= 100")

/** An id that may arrive as a string or a number, normalised to a string. */
export const idTest = type("string | number").pipe(String)
