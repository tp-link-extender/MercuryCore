import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const validate = sqlIn(import.meta.dir)("validate")

/** Validates a session of the given age and time left, and gives the result with the days left afterwards. */
const validated = (age: string, left: string): unknown => {
	const results = runQueries(`
		DEFINE TABLE user SCHEMALESS;
		DEFINE TABLE session SCHEMALESS;
		DEFINE TABLE hasSession TYPE RELATION FROM user TO session;
		CREATE user:a SET username = "Alice";
		CREATE session:s SET created = time::now() - ${age}, expires = time::now() + ${left};
		RELATE user:a->hasSession->session:s;
		LET $sess = session:s;
		${validate}
		RETURN math::round(duration::hours(session:s.expires - time::now()) / 24f);
	`)
	const result = results.at(-3)
	return [result, results.at(-1)]
}

const session = (extended: boolean): object => ({
	extended,
	session: "s",
	user: { username: "Alice" },
})

test.skipIf(!surreal)(
	"a session is only extended once it is halfway to expiring",
	() => {
		expect(validated("10d", "20d")).toMatchObject([session(false), 20])
		expect(validated("20d", "10d")).toMatchObject([session(true), 30])
	}
)

test.skipIf(!surreal)(
	"a session is extended no further than 90 days from its creation, and only once",
	() => {
		expect(validated("80d", "5d")).toMatchObject([session(true), 10])
		expect(validated("80d", "10d")).toMatchObject([session(false), 10])
	}
)
