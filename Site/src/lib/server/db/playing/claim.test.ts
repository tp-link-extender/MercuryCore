import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)

const init = sql("../../init")
const table = init.indexOf("DEFINE TABLE OVERWRITE playing ")
const schema = init.slice(
	table,
	init.indexOf("DEFINE TABLE OVERWRITE recentlyWorn ", table)
)
const full = init.indexOf("DEFINE FUNCTION OVERWRITE fn::placeFull")
const placeFull = init.slice(full, init.indexOf("\n};", full) + 3)

const consume = `
	LET $account = $playing.in;
	LET $username = $account.username;
	LET $place = $playing.out;
	${sql("joinConsume")}
`

const start = (user: string, place: string): string => `
	LET $user = ${user};
	LET $place = ${place};
	UPDATE $place SET clientVersion = clientVersion ?? 2016, storeLaunch = "live" RETURN NONE;
	LET $year = $place.clientVersion;
	LET $connection = "peer";
	LET $clientPort = 20000;
	LET $launch = "live";
	${sql("start")}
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
			LET $ended = type::record("playHistory", record::id($first));
			${sql("ping")}
			${consume}
			SELECT claimed IS NOT NONE AS claimed, record::id(place) AS place, replaced, record::id(user) AS user
				FROM playHistory;
			LET $playing = $second;
			${sql("ping")}
			${sql("claim")}
			SELECT record::id(in) AS user, record::id(out) AS place FROM playing
				WHERE claimed IS NOT NONE ORDER BY user;
			${consume}
		`)
		// An unclaimed ticket leaves the current session alone
		expect(results).toContain(true)
		const session: unknown = expect.any(String)
		expect(
			results.slice(0, results.indexOf("claimed second"))
		).toContainEqual({
			place: { id: 2 },
			session,
			user: { id: "a", permissionLevel: 1, username: "a" },
		})
		expect(results).toContainEqual([
			{ claimed: true, place: 1, replaced: true, user: "a" },
		])
		expect(results).toContainEqual([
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
		LET $playing = playing:unknown; LET $code = "missing";
		${sql("claim")}
	`)
	expect(results.at(-2)).toBeNull()
})

test.skipIf(!surreal)(
	"closing a relay before host confirmation never records a visit",
	() => {
		const results = runQueries(`
		${schema}
		${placeFull}
		CREATE user:a SET username = "Alice", permissionLevel = 1;
		CREATE place:1 SET maxPlayers = 1;
		LET $confirm = false;
		${start("user:a", "place:1")}
		${sql("claim")}
		${consume}
		${sql("lease")}
		LET $reserved = $playing.active AND $playing.admitted IS NOT NONE AND $playing.configured IS NONE;
		${sql("close")}
		${start("user:a", "place:1")}
		${sql("claim")}
		${consume}
		${sql("config")}
		${sql("lease")}
		LET $configured = $playing.active AND $playing.configured IS NOT NONE;
		${sql("close")}
		RETURN [$reserved, $configured, count(SELECT id FROM playHistory), count(SELECT id FROM playHistory WHERE joined IS NOT NONE)];
	`)
		expect(results.at(-1)).toEqual([true, true, 2, 0])
	}
)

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
			${consume}
			LET $playing = (SELECT VALUE id FROM playing WHERE in = user:a AND claimed IS NOT NONE)[0];
			${consume}
			RETURN { lostSlotAdmitted: $playing.admitted IS NOT NONE, slotHeldAdmitted: $late.admitted IS NOT NONE };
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
			lostSlotAdmitted: false,
			slotHeldAdmitted: true,
		})
	}
)

test.skipIf(!surreal)(
	"a session that missed its pings can't take its slot back from someone else",
	() => {
		const results = runQueries(`
			${schema}
			${placeFull}
			CREATE user:a SET username = "a", permissionLevel = 1;
			CREATE user:b SET username = "b", permissionLevel = 1;
			CREATE place:1 SET maxPlayers = 1;
			LET $ended = playHistory:none;
			${start("user:a", "place:1")}
			${sql("claim")}
			LET $first = $playing;
			UPDATE $first SET ping = time::now() - 1m;
			${start("user:b", "place:1")}
			${sql("claim")}
			LET $second = $playing;
			LET $playing = $first;
			${sql("ping")}
			RETURN { slotTaken: $first.active };
			UPDATE $second SET ping = time::now() - 1m;
			${sql("ping")}
			RETURN { slotFree: $first.active };
			LET $playing = playing:unknown;
			${sql("ping")}
		`)
		expect(results).toContainEqual({ slotTaken: false })
		expect(results).toContainEqual({ slotFree: true })
		expect(results.at(-2)).toBe(false)
	}
)

test.skipIf(!surreal)(
	"finished sessions are moved to the history, both when the Site starts and when someone starts to play",
	() => {
		const sessions = `
			CREATE user:b SET username = "b", permissionLevel = 1;
			CREATE place:1;
			CREATE place:2;
			RELATE user:b->playing:lapsed->place:1 SET valid = false, claimed = time::now() - 3h, joined = time::now() - 3h, ping = time::now() - 2h;
			RELATE user:b->playing:quiet->place:1 SET valid = false, claimed = time::now() - 1h, ping = time::now() - 50m;
			RELATE user:b->playing:replaced->place:1 SET valid = false, joined = time::now();
			RELATE user:b->playing:expired->place:1 SET created = time::now() - 6m;
			RELATE user:b->playing:usable->place:1;
			RELATE user:b->playing:elsewhere->place:2 SET valid = false, claimed = time::now() - 3h, ping = time::now() - 2h;
		`
		const state = `
			RETURN {
				current: (SELECT VALUE record::id(id) FROM playing WHERE in = user:b ORDER BY id),
				history: (SELECT record::id(id) AS id, claimed < time::now() - 2h AS claimed, ping < time::now() - 1h AS ping, replaced FROM playHistory ORDER BY id)
			};
		`
		const elsewhere = {
			claimed: true,
			id: "elsewhere",
			ping: true,
			replaced: false,
		}
		const lapsed = { ...elsewhere, id: "lapsed" }
		const replaced = {
			claimed: true, // NONE sorts before every date
			id: "replaced",
			ping: false,
			replaced: true,
		}

		const started = runQueries(`
			${schema} ${placeFull} ${sessions}
			CREATE user:a SET username = "a", permissionLevel = 1;
			${start("user:a", "place:1")}
			${state}
		`)
		expect(started.at(-1)).toEqual({
			current: ["elsewhere", "quiet", "usable"],
			history: [lapsed, replaced],
		})

		// Starting the Site again changes nothing more
		for (const restarts of [1, 2])
			expect(
				runQueries(
					`${schema} ${sessions} ${schema.repeat(restarts)} ${state}`
				).at(-1)
			).toEqual({
				current: ["quiet", "usable"],
				history: [elsewhere, lapsed, replaced],
			})
	}
)

test.skipIf(!surreal)(
	"a gameserver removes moderated players and those who have claimed another ticket",
	() => {
		const joined =
			"valid = false, claimed = time::now() - 1h, joined = time::now() - 1h"
		const ended =
			"created = time::now(), ping = time::now(), joined = time::now()"
		const tickets = [
			"playing",
			"lapsed",
			"banned",
			"unbanned",
			"bannedNotJoined",
			"bannedElsewhere",
			"unknown",
			"replaced",
			"replacedNotJoined",
			"replacedElsewhere",
			"finished",
			"finishedBanned",
			"finishedThenReplaced",
			"unrelated",
		]
		const results = runQueries(`
			${schema}
			DEFINE TABLE moderation TYPE RELATION FROM user TO user;
			CREATE user:ok; CREATE user:banned; CREATE user:unbanned; CREATE user:gone; CREATE user:mod;
			CREATE place:1; CREATE place:2;
			RELATE user:mod->moderation->user:banned SET active = true;
			RELATE user:mod->moderation->user:unbanned SET active = false;
			RELATE user:ok->playing:playing->place:1 SET ${joined};
			RELATE user:unbanned->playing:lapsed->place:1 SET ${joined}, created = time::now() - 2d, ping = time::now() - 2d;
			RELATE user:unbanned->playing:unbanned->place:1 SET ${joined};
			RELATE user:banned->playing:banned->place:1 SET ${joined};
			RELATE user:banned->playing:bannedNotJoined->place:1 SET valid = false, claimed = time::now();
			RELATE user:banned->playing:bannedElsewhere->place:2 SET ${joined};
			RELATE user:gone->playing:unclaimed->place:1;
			CREATE playHistory:replaced SET ${ended}, place = place:1, user = user:gone, replaced = true;
			CREATE playHistory:replacedNotJoined SET ${ended}, joined = NONE, place = place:1, user = user:gone, replaced = true;
			CREATE playHistory:replacedElsewhere SET ${ended}, place = place:2, user = user:gone, replaced = true;
			CREATE playHistory:finished SET ${ended}, place = place:1, user = user:gone, replaced = false;
			CREATE playHistory:finishedBanned SET ${ended}, place = place:1, user = user:banned, replaced = false;
			CREATE playHistory:finishedThenReplaced SET ${ended}, place = place:1, user = user:ok, replaced = false;
			LET $place = place:1;
			LET $playing = [${tickets.map(t => `playing:${t}`).join(",")}];
			LET $ended = [${tickets.map(t => `playHistory:${t}`).join(",")}];
			${sql("toRemove")}
		`)
		expect(results.at(-1)).toEqual([
			"banned",
			"replaced",
			"finishedBanned",
			"finishedThenReplaced",
		])
	}
)

test.skipIf(!surreal)(
	"mobile restrictions apply at claim and final admission even to staff, without blocking desktop",
	() => {
		const rows = runQueries(`
			${schema}
			${placeFull}
			CREATE user:a SET permissionLevel = 3;
			CREATE place:1 SET clientVersion = 2016, mobileEnabled = false;
			LET $mobile = false;
			${start("user:a", "place:1")}
			LET $mobile = true;
			${sql("claim")}
			LET $nativeBlocked = $playing.claimed IS NONE;
			UPDATE place:1 SET mobileEnabled = true;
			${sql("claim")}
			LET $claimed = $playing.claimed IS NOT NONE;
			UPDATE place:1 SET mobileEnabled = false;
			${consume}
			LET $blocked = $playing.admitted IS NONE;
			${start("user:a", "place:1")}
			LET $mobile = false;
			${sql("claim")}
			LET $browserBlocked = $playing.claimed IS NONE;
			UPDATE place:1 SET mobileEnabled = true, clientVersion = 2013;
			${sql("claim")}
			LET $legacyBlocked = $playing.claimed IS NONE;
			UPDATE place:1 SET mobileEnabled = false, clientVersion = 2016;
			${start("user:a", "place:1")}
			${sql("claim")}
			${consume}
			RETURN [$nativeBlocked, $claimed, $blocked, $browserBlocked, $legacyBlocked, $playing.admitted IS NOT NONE];
		`)
		expect(rows.at(-1)).toEqual([true, true, true, true, true, true])
	}
)

test.skipIf(!surreal)(
	"closing a place blocks outstanding tickets except for level 3 and above",
	() => {
		const rows = runQueries(`
		${schema}
		${placeFull}
		CREATE user:a SET permissionLevel = 2;
		CREATE user:b SET permissionLevel = 3;
		CREATE place:1;
		${start("user:a", "place:1")}
		${sql("claim")}
		UPDATE place:1 SET joinsDisabled = true;
		${consume}
		LET $blocked = $playing.admitted IS NONE;
		${start("user:a", "place:1")}
		${sql("claim")}
		LET $refused = $playing.claimed IS NONE;
		${start("user:b", "place:1")}
		${sql("claim")}
		${consume}
		RETURN [$blocked, $refused, $playing.admitted IS NOT NONE];
	`)
		expect(rows.at(-1)).toEqual([true, true, true])
	}
)

test.skipIf(!surreal)(
	"link-only access rejects earlier public tickets and rechecks the link at admission",
	() => {
		const results = runQueries(`
			${schema}
			${placeFull}
			CREATE user:guest SET permissionLevel=1;
			CREATE place:1 SET featured=false, privateServer=false;
			${start("user:guest", "place:1")}
			LET $privateServer = true;
			LET $joinsDisabled = false;
			${sql("../places/privacy")}
			${sql("claim")}
			LET $publicBlocked = $playing.claimed IS NONE;

			LET $privateTicket = $place.privateTicket;
			${start("user:guest", "place:1")}
			${sql("claim")}
			LET $claimed = $playing.claimed IS NOT NONE;
			${sql("../places/privateTicket")}
			${consume}
			LET $oldBlocked = $playing.admitted IS NONE;

			${start("user:guest", "place:1")}
			${sql("claim")}
			LET $staleBlocked = $playing.claimed IS NONE;
			LET $privateTicket = $place.privateTicket;
			${start("user:guest", "place:1")}
			${sql("claim")}
			${consume}
			RETURN [$publicBlocked, $claimed, $oldBlocked, $staleBlocked, $playing.admitted IS NOT NONE];
		`)
		expect(results.at(-1)).toEqual([true, true, true, true, true])
	}
)
