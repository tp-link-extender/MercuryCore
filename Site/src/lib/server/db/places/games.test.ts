import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const start = init.indexOf("DEFINE TABLE OVERWRITE gameRanking")
const ranking = init.slice(start, init.indexOf("BEGIN TRANSACTION;", start))
const audit = init.slice(
	init.indexOf("DEFINE FUNCTION OVERWRITE fn::auditLog"),
	init.indexOf("DEFINE FUNCTION OVERWRITE fn::clampPages")
)

test.skipIf(!surreal)(
	"only administrators may feature a public place and privacy clears the selection",
	() => {
		const results = runQueries(`
			${audit}
			CREATE user:mod SET permissionLevel = 4;
			CREATE user:admin SET permissionLevel = 5;
			CREATE place:1 SET deleted = false, privateServer = false, featured = false;
			CREATE place:2 SET deleted = true, privateServer = false, featured = false;
			LET $place = place:1;
			LET $admin = user:mod;
			LET $note = "test";
			LET $featured = true;
			${sql("feature")}
			LET $admin = user:admin;
			${sql("feature")}
			${sql("feature")}
			LET $featured = false;
			LET $admin = user:mod;
			${sql("feature")}
			LET $admin = user:admin;
			${sql("feature")}
			LET $featured = true;
			${sql("feature")}
			LET $privateServer = true;
			${sql("privacy")}
			${sql("feature")}
			LET $place = place:2;
			${sql("feature")}
			SELECT VALUE featured FROM place ORDER BY id;
			SELECT VALUE user FROM auditLog;
		`)
		expect(results.at(-2)).toEqual([false, false])
		expect(results.filter(row => typeof row === "boolean")).toEqual([
			false,
			true,
			false,
			false,
			true,
			true,
			false,
			false,
		])
		expect(results.at(-1)).toEqual([
			"user:admin",
			"user:admin",
			"user:admin",
		])
	}
)

test.skipIf(!surreal)(
	"featured games keep their rank by players and approval in the grid and appear in the first-page carousel",
	() => {
		const results = runQueries(`
			${ranking}
			FOR $id IN 1..=7 {
				CREATE type::record("place", $id) SET privateServer = $id = 6, deleted = $id = 7, featured = $id IN [4, 5],
					clientVersion = IF $id IN [2, 5] { 2013 } ELSE { 2016 };
			};
			RELATE user:a->playing->place:4 SET active = true, joined = time::now();
			RELATE user:b->playing->place:5 SET active = true;
			RELATE user:a->playing->place:1 SET active = false;
			RELATE user:a->likes->place:3;
			RELATE user:a->likes->place:2;
			RELATE user:b->dislikes->place:2;
			LET $version = NULL;
			LET $owned = [];
			LET $limit = 2;
			LET $offset = 0;
			${sql("games")}
			LET $offset = 2;
			${sql("games")}
			LET $offset = 4;
			${sql("games")}
			LET $offset = 2;
			LET $version = 2016;
			LET $owned = [6];
			${sql("games")}
			LET $offset = 0;
			${sql("games")}
		`)
		const [first, second, third, filteredSecond, filteredFirst] =
			results.filter(
				row => row && typeof row === "object" && "places" in row
			)
		const game = (id: number): unknown => expect.objectContaining({ id })
		expect(first).toEqual({
			featured: [game(4), game(5)],
			places: [game(4), game(3)],
			total: 5,
		})
		expect(second).toEqual({
			featured: [],
			places: [expect.objectContaining({ id: 2, rating: 50 }), game(1)],
			total: 5,
		})
		expect(third).toEqual({
			featured: [],
			places: [game(5)],
			total: 5,
		})
		expect(filteredSecond).toEqual({
			featured: [],
			places: [game(1), game(6)],
			total: 4,
		})
		expect(filteredFirst).toEqual({
			featured: [game(4)],
			places: [game(4), game(3)],
			total: 4,
		})
	}
)

test.skipIf(!surreal)(
	"mobile play defaults on, preserves opt-outs, and filters both lists before pagination",
	() => {
		const field = init.slice(
			init.indexOf("DEFINE FIELD OVERWRITE mobileEnabled ON place"),
			init.indexOf("DEFINE FIELD OVERWRITE name ON place")
		)
		const rows = runQueries(`
			${ranking}
			CREATE place:1 SET clientVersion = 2016;
			${field}
			CREATE place:2 SET clientVersion = 2016;
			CREATE place:3 SET clientVersion = 2013;
			UPDATE place SET deleted = false, privateServer = false, featured = true;
			LET $place = place:2;
			LET $network = { clientVersion: 2016, maxPlayers: 32, mobileEnabled: false };
			${sql("network")}
			${field}
			RETURN [place:1.mobileEnabled, place:2.mobileEnabled, place:3.mobileEnabled];
			RELATE user:a->playing->place:2 SET active = true, joined = time::now();
			LET $owned = [];
			LET $version = NULL;
			LET $limit = 1;
			LET $offset = 0;
			LET $mobileOnly = true;
			${sql("games")}
			LET $mobileOnly = false;
			${sql("games")}
		`)
		expect(rows).toContainEqual([true, false, true])
		const listings = rows.filter(
			row => row && typeof row === "object" && "places" in row
		)
		expect(listings[0]).toMatchObject({
			featured: [{ id: 1 }],
			places: [{ id: 1 }],
			total: 1,
		})
		expect(listings[1]).toMatchObject({ places: [{ id: 2 }], total: 3 })
	}
)

test.skipIf(!surreal)(
	"a tie across pages keeps the previous order until the score is beaten",
	() => {
		const results = runQueries(`
			${ranking}
			FOR $id IN 1..=17 {
				LET $p = type::record("place", $id);
				CREATE $p SET deleted = false, privateServer = false, featured = false, clientVersion = 2016;
				IF $id != 16 { RELATE user:a->playing->$p SET active = true, joined = time::now(); };
			};
			LET $version = NULL;
			LET $owned = [];
			LET $limit = 16;
			LET $offset = 16;
			${sql("games")}
			LET $version = 2013;
			${sql("games")}
			LET $version = NULL;
			RELATE user:b->playing->place:16 SET active = true, joined = time::now();
			${sql("games")}
			RELATE user:b->likes->place:16;
			${sql("games")}
		`)
		const listings = results.filter(
			row => row && typeof row === "object" && "places" in row
		)
		const last = (id: number): unknown => ({
			featured: [],
			places: [expect.objectContaining({ id })],
			total: 17,
		})
		expect(listings).toEqual([
			last(16),
			{ featured: [], places: [], total: 0 },
			last(16),
			last(17),
		])
	}
)

test.skipIf(!surreal)(
	"ratings retain fractional percentages when sorting",
	() => {
		const results = runQueries(`
			${ranking}
			FOR $id IN 1..=2 {
				CREATE type::record("place", $id) SET deleted = false, privateServer = false, featured = false;
			};
			FOR $i IN 1..=50 {
				LET $voter = type::record("user", $i);
				IF $i <= 33 { RELATE $voter->likes->place:1; } ELSE { RELATE $voter->dislikes->place:1; };
			};
			RELATE user:a->likes->place:2;
			RELATE user:b->likes->place:2;
			RELATE user:c->dislikes->place:2;
			LET $owned = [];
			LET $version = NULL;
			LET $limit = 16;
			LET $offset = 0;
			${sql("games")}
		`)
		expect(results.at(-2)).toMatchObject({
			places: [
				{ id: 2, rating: 200 / 3 },
				{ id: 1, rating: 66 },
			],
		})
	}
)
