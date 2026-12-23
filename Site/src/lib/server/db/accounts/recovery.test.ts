import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

// The test shell takes the query as a single line, so comments have to go
const recovery = readFileSync(
	join(import.meta.dir, "recovery.surql"),
	"utf8"
).replaceAll(/#[^\n]*/g, "")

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
