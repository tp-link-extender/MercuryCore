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

test.skipIf(!surreal)(
	"the migration resumes through its index and finishes once",
	() => {
		const candidates = sql("starterCandidates")
		const select = candidates.match(/SELECT [^;]+;/)?.[0]
		const results = runQueries(`
		${setup}
		DEFINE INDEX starterPlaceCheckedI ON user FIELDS starterPlaceChecked;
		FOR $n IN 0..27 { CREATE type::record("user", <string>$n) SET username = <string>$n; };
		EXPLAIN ${select}
		${candidates}
		RETURN record::exists(stuff:starterPlacesV1);
		UPDATE (SELECT VALUE id FROM user LIMIT 25) SET starterPlaceChecked = true RETURN NONE;
		${candidates}
		RETURN record::exists(stuff:starterPlacesV1);
		UPDATE user SET starterPlaceChecked = true RETURN NONE;
		${candidates}
		RETURN [stuff:starterPlacesV1.completedAt IS NOT NONE, (INFO FOR TABLE user).indexes.starterPlaceCheckedI IS NONE];
		CREATE user:later SET username = "Later" RETURN NONE;
		${candidates}
	`)
		expect(results).toContainEqual(expect.stringContaining("IndexScan"))
		const [first, early, , rest, pending, , last, completed, , restart] =
			results.slice(-10)
		expect(first).toHaveLength(25)
		expect(early).toBe(false)
		expect(rest).toHaveLength(2)
		expect(pending).toBe(false)
		expect(last).toEqual([])
		expect(completed).toEqual([true, true])
		expect(restart).toBeNull()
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
			SELECT VALUE privateServer FROM ONLY $place;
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
			expect(results.filter(value => typeof value === "boolean")).toEqual(
				[false, true]
			)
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

test.skipIf(!surreal)(
	"the backfill reserves once and skips checked members on restart",
	() => {
		const results = runQueries(`
		${setup}
		CREATE user:alice SET username = "Alice";
		CREATE user:bob SET username = "Bob";
		LET $user = user:bob;
		LET $place = NONE;
		${sql("skipStarter")}
		${sql("starterCandidates")}
		LET $user = user:alice;
		${sql("reserveStarter")}
		LET $starterPlace = place:987654321;
		${sql("reserveStarter")}
		SELECT VALUE id FROM place;
		LET $place = place:123456789;
		${sql("finishStarter")}
		${sql("skipStarter")}
		SELECT name, privateServer FROM ONLY $place;
		${sql("starterCandidates")}
	`)
		expect(results).toContainEqual([
			{ id: "user:alice", username: "Alice" },
		])
		expect(results).toContainEqual(["place:123456789"])
		expect(results.at(-2)).toEqual({
			name: "Alice's place",
			privateServer: false,
		})
		expect(results.at(-1)).toEqual([])
	}
)

test.skipIf(!surreal)(
	"a concurrent purchase discards only the pending starter",
	() => {
		const results = runQueries(`
		${setup}
		CREATE user:alice SET username = "Alice";
		LET $user = user:alice;
		${sql("reserveStarter")}
		CREATE place:987654321 SET name = "Purchased";
		LET $place = $starterPlace;
		${sql("skipStarter")}
		${sql("finishStarter")}
		SELECT VALUE name FROM place;
		${sql("starterCandidates")}
	`)
		expect(results.at(-2)).toEqual(["Purchased"])
		expect(results.at(-1)).toEqual([])
	}
)
