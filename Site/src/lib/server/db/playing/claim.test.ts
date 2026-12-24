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
const full = init.indexOf("DEFINE FUNCTION OVERWRITE fn::placeFull")
const placeFull = init.slice(full, init.indexOf("\n};", full) + 3)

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
			${placeFull}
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
		expect(results.at(-6)).toEqual([
			{ place: 2, user: "a" },
			{ place: 1, user: "b" },
		])
		expect(results.at(-2)).toHaveLength(1)
	}
)

test.skipIf(!surreal)("an unknown ticket claims nothing", () => {
	const results = runQueries(`
		${schema}
		${placeFull}
		LET $playing = playing:unknown;
		${sql("claim")}
	`)
	expect(results.at(-2)).toBeNull()
})

test.skipIf(!surreal)("a moderated user can't claim a ticket", () => {
	const results = runQueries(`
		${schema}
		${placeFull}
		DEFINE TABLE moderation TYPE RELATION FROM user TO user;
		CREATE user:a SET username = "a", permissionLevel = 1;
		CREATE user:mod SET username = "mod", permissionLevel = 4;
		CREATE place:1;
		${start("user:a", "place:1")}
		RELATE user:mod->moderation->user:a SET active = true;
		${sql("claim")}
		RETURN $playing.claimed IS NONE;
		UPDATE moderation SET active = false;
		${sql("claim")}
	`)
	expect(results.at(-2)).toMatchObject({ user: { id: "a" } })
	expect(results.filter(row => row === true)).toHaveLength(1)
})

test.skipIf(!surreal)(
	"starting to play replaces the user's unclaimed ticket and keeps their claimed session",
	() => {
		const results = runQueries(`
			${schema}
			${placeFull}
			CREATE user:a SET username = "a", permissionLevel = 1;
			CREATE place:1;
			${start("user:a", "place:1")}
			${sql("claim")}
			LET $claimed = $playing;
			${start("user:a", "place:1")}
			LET $unclaimed = $playing;
			${start("user:a", "place:1")}
			SELECT VALUE { claimed: id = $claimed, latest: id = $playing, replaced: id = $unclaimed }
				FROM playing ORDER BY created;
		`)
		expect(results.at(-1)).toEqual([
			{ claimed: true, latest: false, replaced: false },
			{ claimed: false, latest: true, replaced: false },
		])
	}
)

test.skipIf(!surreal)(
	"a full server only takes moderators and players who are already in it",
	() => {
		const attempt = (user: string, label: string): string => `
			${start(user, "place:1")}
			RETURN "${label} checked";
			${sql("../places/full")}
			${sql("claim")}
		`
		const results = runQueries(`
			${schema}
			${placeFull}
			CREATE user:a SET username = "a", permissionLevel = 1;
			CREATE user:b SET username = "b", permissionLevel = 3;
			CREATE user:c SET username = "c", permissionLevel = 1;
			CREATE user:mod SET username = "mod", permissionLevel = 4;
			CREATE place:1 SET maxPlayers = 1;
			${attempt("user:a", "first")}
			LET $first = $playing;
			${attempt("user:b", "second")}
			RETURN $playing.valid AND $playing.claimed IS NONE;
			${attempt("user:a", "rejoin")}
			${attempt("user:mod", "moderator")}
			UPDATE playing SET ping = time::now() - 1m WHERE in = user:a OR in = user:mod;
			${attempt("user:c", "after leaving")}
			LET $late = (SELECT VALUE id FROM playing WHERE in = user:c)[0];
			LET $playing = $late;
			${sql("joinConsume")}
			LET $playing = (SELECT VALUE id FROM playing WHERE in = user:a AND claimed IS NOT NONE)[0];
			${sql("joinConsume")}
			RETURN { lostSlotJoined: $playing.joined IS NOT NONE, slotHeldJoined: $late.joined IS NOT NONE };
			UPDATE place:1 SET maxPlayers = 0;
			${attempt("user:b", "unlimited")}
		`)
		const after = (label: string): unknown[] => {
			const from = results.indexOf(`${label} checked`) + 1
			const next = results.findIndex(
				(row, i) =>
					i > from &&
					typeof row === "string" &&
					row.endsWith("checked")
			)
			return results.slice(from, next === -1 ? undefined : next)
		}
		for (const [label, id] of [
			["first", "a"],
			["rejoin", "a"],
			["moderator", "mod"],
			["after leaving", "c"],
			["unlimited", "b"],
		] as const) {
			expect(after(label)[0]).toBe(false)
			expect(JSON.stringify(after(label))).toContain(
				`"user":{"id":"${id}"`
			)
		}
		expect(after("second")[0]).toBe(true)
		expect(after("second")).toContain("full")
		// The ticket still works once there is room
		expect(after("second")).toContain(true)

		// The first player's slot was taken while they were still loading
		expect(results).toContainEqual({
			lostSlotJoined: false,
			slotHeldJoined: true,
		})
	}
)
