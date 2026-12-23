import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

// The test shell takes the query as a single line, so comments have to go
const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#[^\n]*/g,
		""
	)

const setup = `
	DEFINE TABLE user SCHEMALESS;
	DEFINE TABLE session SCHEMALESS;
	DEFINE TABLE hasSession TYPE RELATION FROM user TO session;
	DEFINE TABLE recoveryCode SCHEMALESS;
	CREATE user:a SET hashedPassword = "old", lastOnline = d'2020-01-01T00:00:00Z';
	LET $user = user:a;
	LET $previous = NONE;
	LET $hash = "first";
	LET $currentHash = "old";
`

const outcome = `
	RETURN {
		password: user:a.hashedPassword,
		sessions: (SELECT VALUE record::id(id) FROM session),
		written: user:a.lastOnline > d'2020-01-01T00:00:00Z'
	};
`

test.skipIf(!surreal)(
	"a session is made for the current password, and writes to the user so that a password change conflicts with it",
	() => {
		const results = runQueries(`
			${setup}
			LET $hashedPassword = "old";
			${sql("create")}
			${outcome}
		`)
		expect(results.at(-3)).toBe(true)
		expect(results.at(-1)).toEqual({
			password: "old",
			sessions: ["first"],
			written: true,
		})
	}
)

test.skipIf(!surreal)(
	"a login that checked the old password gets no session once it has changed",
	() => {
		const results = runQueries(`
			${setup}
			LET $hashedPassword = "old";
			${sql("create")}
			LET $hashedPassword = "new";
			${sql("../accounts/changePassword")}
			LET $hashedPassword = "old";
			LET $hash = "second";
			${sql("create")}
			${outcome}
		`)
		expect(results.at(-3)).toBe(false)
		expect(results.at(-1)).toMatchObject({ password: "new", sessions: [] })
	}
)

test.skipIf(!surreal)(
	"a password change checked against an old password does nothing",
	() => {
		const results = runQueries(`
			${setup}
			LET $hashedPassword = "old";
			${sql("create")}
			LET $currentHash = "older";
			LET $hashedPassword = "attacker";
			${sql("../accounts/changePassword")}
			${outcome}
		`)
		expect(results.at(-3)).toBe(false)
		expect(results.at(-1)).toMatchObject({
			password: "old",
			sessions: ["first"],
		})
	}
)
