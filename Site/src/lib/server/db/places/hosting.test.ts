import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)

const init = sql("../../init")
const table = init.indexOf("DEFINE TABLE OVERWRITE place ")
const schema = init.slice(
	init.lastIndexOf("BEGIN TRANSACTION;", table),
	init.indexOf("DEFINE TABLE OVERWRITE playing ", table)
)

test.skipIf(!surreal)(
	"place creation and client version changes survive a legacy upgrade and restart",
	() => {
		const results = runQueries(`
			DEFINE TABLE place SCHEMALESS;
			CREATE place:1 SET dedicated = false, serverAddress = "", serverPort = 53640, serverTicket = "old", privateTicket = "invite";
			DEFINE TABLE OVERWRITE place SCHEMAFULL;
			DEFINE FIELD id ON place TYPE int;
			DEFINE FIELD privateTicket ON place TYPE option<string>;
			${schema}
			LET $id = 2;
			LET $description = "test";
			LET $name = "New";
			LET $clientVersion = 2013;
			LET $maxPlayers = 10;
			${sql("create")}
			LET $place = place:2;
			${sql("serverTicket")}
			LET $launch = $place.runtimeTicket;
			${schema}
			RETURN $launch IS NOT NONE AND $launch = $place.runtimeTicket;
			LET $network = { clientVersion: 2016, maxPlayers: 12 };
			${sql("network")}
			LET $place = place:1;
			${sql("network")}
			SELECT * FROM place ORDER BY id;
		`)
		expect(results).toContain(true)
		const rows = results.at(-1)
		expect(rows).toMatchObject([
			{
				clientVersion: 2016,
				featured: false,
				id: "place:1",
				maxPlayers: 12,
				privateTicket: "invite",
			},
			{
				clientVersion: 2016,
				featured: false,
				id: "place:2",
				maxPlayers: 12,
				name: "New",
			},
		])
		expect(JSON.stringify(rows)).not.toMatch(
			/serverPort|serverTicket|serverAddress|dedicated/
		)
	}
)

test.skipIf(!surreal)(
	"Studio reserves a publication once and republishing only changes the timestamp",
	() => {
		const results = runQueries(`
			${schema}
			LET $id = 1;
			LET $description = "test";
			LET $name = "New";
			LET $clientVersion = 2013;
			LET $maxPlayers = 10;
			LET $publicationKey = "alice:submission";
			LET $publicationHash = "original";
			${sql("create")}
			${schema}
			LET $id = 2;
			${sql("create")}
			LET $place = place:1;
			UPDATE $place SET updated = d'2020-01-01T00:00:00Z';
			${sql("touch")}
			${sql("publication")}
			SELECT clientVersion, maxPlayers, updated > d'2020-01-01T00:00:00Z' AS published FROM place;
		`)
		expect(results.at(-2)).toMatchObject([
			{ id: 1, publicationHash: "original" },
		])
		expect(results.at(-1)).toEqual([
			{ clientVersion: 2013, maxPlayers: 10, published: true },
		])
	}
)

test.skipIf(!surreal)(
	"only the current launch credential can update presence",
	() => {
		const results = runQueries(`
		CREATE place:1 SET deleted = false, serverTicket = "legacy", serverPing = 0;
		LET $place = place:1;
		LET $ticket = "legacy";
		${sql("pingServer")}
		${sql("serverTicket")}
		LET $ticket = $place.runtimeTicket;
		${sql("serverTicket")}
		${sql("pingServer")}
		SELECT VALUE serverPing FROM ONLY $place;
		LET $ticket = $place.runtimeTicket;
		${sql("pingServer")}
		SELECT VALUE serverPing FROM ONLY $place;
	`)
		expect(results.at(-4)).toBe(0)
		expect(results.at(-1)).toBeGreaterThan(0)
	}
)

test.skipIf(!surreal)(
	"place pages and settings omit all hosting credentials and addresses",
	() => {
		const results = runQueries(`
		DEFINE FUNCTION fn::currentContent($items: array) { RETURN "test"; };
		CREATE place:1 SET description = [], name = "Test", privateTicket = "invite",
			serverTicket = "legacy", runtimeTicket = "secret", storeLaunch = "launch", serverAddress = "old", serverPort = 1234;
		LET $place = place:1;
		LET $user = user:me;
		${sql("page")}
		${sql("settings")}
	`)
		for (const rows of results.slice(-2)) {
			expect(rows).toMatchObject([
				{ name: "Test", privateTicket: "invite" },
			])
			expect(JSON.stringify(rows)).not.toMatch(
				/serverTicket|runtimeTicket|storeLaunch|serverAddress|serverPort/
			)
		}
	}
)

test.skipIf(!surreal)(
	"Studio previews use the current place thumbnail independently of the icon",
	() => {
		const results = runQueries(`
		${schema}
		CREATE place:1 SET name = "Game", iconVersion = "cover", customThumbnail = true, thumbnailVisibility = "Visible", thumbnailVersion = "uploaded";
		LET $ids = [place:1];
		${sql("studio")}
		UPDATE place:1 SET customThumbnail = false, thumbnailVisibility = NONE, thumbnailVersion = "rendered";
		${sql("studio")}
	`)
		expect(results.at(-3)).toEqual([
			{
				customThumbnail: true,
				id: 1,
				name: "Game",
				thumbnailVersion: "uploaded",
				thumbnailVisibility: "Visible",
			},
		])
		expect(results.at(-1)).toEqual([
			{
				customThumbnail: false,
				id: 1,
				name: "Game",
				thumbnailVersion: "rendered",
				thumbnailVisibility: null,
			},
		])
	}
)

test.skipIf(!surreal)("deleted places have no page or address", () => {
	const results = runQueries(`
		DEFINE FUNCTION fn::currentContent($items: array) { RETURN "test"; };
		CREATE place:1 SET description = [], name = "Kept", deleted = false;
		CREATE place:2 SET description = [], name = "Deleted", deleted = true;
		LET $user = user:me;
		LET $place = place:1;
		${sql("page")}
		${sql("idSummary")}
		LET $place = place:2;
		${sql("page")}
		${sql("idSummary")}
	`)
	expect(results.at(-5)).toMatchObject([{ name: "Kept" }])
	expect(results.at(-4)).toMatchObject([{ name: "Kept" }])
	expect(results.slice(-2)).toEqual([[], []])
})

test.skipIf(!surreal)(
	"closing a place invalidates its link, and saving link access twice preserves it",
	() => {
		const rows = runQueries(`
		LET $place = place:1;
		CREATE place:1 SET privateServer = true, privateTicket = "old", featured = false;
		LET $privateServer = true;
		LET $joinsDisabled = true;
		${sql("privacy")}
		LET $closed = $place.privateServer AND $place.joinsDisabled AND $place.privateTicket != "old";
		LET $previous = $place.privateTicket;
		LET $joinsDisabled = false;
		${sql("privacy")}
		LET $link = $place.privateTicket;
		${sql("privacy")}
		RETURN [$closed, !$place.joinsDisabled, $previous != $link, $link = $place.privateTicket];
	`)
		expect(rows.at(-1)).toEqual([true, true, true, true])
	}
)
