import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const recovery = sqlIn(import.meta.dir)("recovery")

test.skipIf(!surreal)(
	"recovery gives the account's own address, even when a lookalike address matches it",
	() => {
		// The first character is the Kelvin sign, which lowercases to an ordinary k
		const results = runQueries(`
			DEFINE TABLE user SCHEMALESS;
			DEFINE TABLE recoveryCode SCHEMALESS;
			CREATE user:a SET email = "kim@example.com", emailLower = "kim@example.com";
			LET $email = "\u212Aim@example.com";
			LET $hash = "hash";
			${recovery}
		`)
		expect(results).toContainEqual({
			email: "kim@example.com",
			id: "user:a",
			locale: null,
		})
	}
)
