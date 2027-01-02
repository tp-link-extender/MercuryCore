import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const setup = `
	DEFINE TABLE user SCHEMALESS;
	DEFINE TABLE stuff SCHEMALESS;
	DEFINE TABLE place SCHEMALESS;
	LET $username = "Alice";
	LET $email = "";
	LET $starterPlace = place:123456789;
	LET $settings = { name: "Alice's place", privateServer: true };
`

for (const closed of [false, true])
	test.skipIf(!surreal)(
		`a delayed grant preserves ${closed ? "closed" : "link-only"} access`,
		() => {
			const results = runQueries(`
			${setup}
			${sql("createUser")}
			LET $user = (SELECT VALUE id FROM user)[0];
			LET $place = $starterPlace;
			LET $privateServer = true;
			LET $joinsDisabled = ${closed};
			${sql("../places/privacy")}
			${sql("finishStarter")}
			RETURN [$place.privateServer, $place.joinsDisabled, $user.pendingStarterPlace IS NONE];
		`)
			expect(results.at(-1)).toEqual([true, closed, true])
		}
	)

for (const signup of ["createInitial", "createUser"])
	test.skipIf(!surreal)(
		`${signup} reserves a place and publishes it only once`,
		() => {
			const results = runQueries(`
			${setup}
			${sql(signup)}
			LET $user = (SELECT VALUE id FROM user)[0];
			DEFINE TABLE session SCHEMALESS;
			DEFINE TABLE hasSession TYPE RELATION FROM user TO session;
			LET $sess = session:s;
			CREATE $sess SET created = time::now(), expires = time::now() + 30d;
			RELATE $user->hasSession->$sess;
			${sql("../sessions/validate")}
			LET $place = $user.pendingStarterPlace;
			SELECT name, privateServer FROM ONLY $place;
			${sql("finishStarter")}
			RETURN [$place.privateServer, $user.pendingStarterPlace IS NONE];
			UPDATE $place SET privateServer = true;
			${sql("finishStarter")}
			SELECT VALUE privateServer FROM ONLY $place;
		`)
			expect(results).toContainEqual(
				expect.objectContaining({
					user: expect.objectContaining({
						pendingStarterPlace: 123456789,
					}),
				})
			)
			expect(results).toContainEqual({
				name: "Alice's place",
				privateServer: true,
			})
			expect(results).toContainEqual([false, true])
			expect(results.at(-1)).toBe(true)
		}
	)

test.skipIf(!surreal)("an exhausted invite reserves no place", () => {
	const results = runQueries(`
		${setup}
		DEFINE TABLE regKey SCHEMALESS;
		CREATE regKey:empty SET usesLeft = 0;
		LET $key = regKey:empty;
		${sql("createUser")}
		RETURN [count(SELECT * FROM user), count(SELECT * FROM place)];
	`)
	expect(results.at(-1)).toEqual([0, 0])
})
