import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#.*$/gm,
		""
	)

const init = sql("../../init")
const table = init.indexOf("DEFINE TABLE OVERWRITE playing ")
const schema = init.slice(
	table,
	init.indexOf("DEFINE TABLE OVERWRITE recentlyWorn ", table)
)

const start = (user: string, place: string): string => `
	LET $user = ${user};
	LET $place = ${place};
	${sql("../places/startPlaying")}
	LET $playing = (SELECT VALUE id FROM playing WHERE valid AND in = $user)[0];
`

test.skipIf(!surreal)(
	"claiming a ticket ends the user's earlier session, which can no longer be pinged",
	() => {
		const results = runQueries(`
			${schema}
			CREATE user:a SET username = "a", permissionLevel = 1;
			CREATE user:b SET username = "b", permissionLevel = 1;
			CREATE place:1;
			CREATE place:2;
			${start("user:b", "place:1")}
			${sql("claim")}
			${start("user:a", "place:1")}
			${sql("claim")}
			LET $first = $playing;
			${start("user:a", "place:2")}
			RETURN $first.claimed IS NOT NONE;
			${sql("claim")}
			RETURN "claimed second";
			LET $second = $playing;
			LET $playing = $first;
			${sql("ping")}
			${sql("joinConsume")}
			LET $playing = $second;
			${sql("ping")}
			${sql("claim")}
			SELECT record::id(in) AS user, record::id(out) AS place FROM playing
				WHERE claimed IS NOT NONE ORDER BY user;
			${sql("joinConsume")}
		`)
		// An unclaimed ticket leaves the current session alone
		expect(results).toContain(true)
		expect(
			results.slice(0, results.indexOf("claimed second"))
		).toContainEqual({
			place: { id: 2 },
			user: { id: "a", permissionLevel: 1, username: "a" },
		})
		expect(results.at(-2)).toEqual([
			{ place: 2, user: "a" },
			{ place: 1, user: "b" },
		])
		expect(results.at(-1)).toHaveLength(1)
	}
)
