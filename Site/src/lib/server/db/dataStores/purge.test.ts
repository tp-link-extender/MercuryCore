import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const setup = `
	${init.slice(init.indexOf("DEFINE TABLE OVERWRITE playerProfile"), init.indexOf("DEFINE TABLE OVERWRITE banner"))}
	${init.slice(init.lastIndexOf("BEGIN TRANSACTION;", init.indexOf("DEFINE TABLE OVERWRITE place ")), init.indexOf("DEFINE TABLE OVERWRITE playing "))}
	${init.slice(init.indexOf("DEFINE FUNCTION OVERWRITE fn::endSessions"), init.indexOf("DEFINE FUNCTION OVERWRITE fn::tidySessions"))}
	DEFINE TABLE playHistory;
	CREATE user:a;
	LET $name = "Game";
	LET $place = place:42;
	LET $id = 42;
	LET $launch = "new";
	FOR $p IN [42,43] {
		CREATE type::record("place",$p) SET name=$name, storeLaunch="old", runtimeTicket="host", serverPing=100, storeKeys=2, storeBytes=2, profileBytes=4, profileCount=1;
		FOR $kind IN ["standard","sorted"] {
			CREATE type::record("dataStoreEntry",[$p,$kind,"global","data","key"]) SET serialised="1";
		};
		CREATE type::record("playerProfile",[$p,"a"]) SET xml="save", session="s", joined=time::now(), player=1, sequence=1;
		CREATE type::record("profileLease",[$p,"a"]) SET session="s", joined=time::now(), player=1, sequence=1;
	};
	RELATE user:a->playing->place:42 SET joined=time::now(), claimed=time::now();
	${sql("reservePurge")}
	LET $purgeId = $place.purgeToken;
`

test.skipIf(!surreal)(
	"purging blocks launches, retires saves and sessions, and only clears the target game's quota and records",
	() => {
		const rows = runQueries(`${setup}
		${sql("reservePurge")}
		${sql("../places/serverTicket")}
		RETURN $place.purgeToken = $purgeId AND $purgeId != NONE AND $place.storeLaunch = "old";
		${sql("purge")}
		RETURN [$place.storeKeys,$place.storeBytes,$place.profileBytes,$place.profileCount,$place.serverPing,$place.runtimeTicket,$place.storeLaunch,$place.purgeToken];
		RETURN {
			stores: (SELECT VALUE record::id(id)[0] FROM dataStoreEntry),
			profiles: (SELECT VALUE record::id(id)[0] FROM playerProfile),
			leases: (SELECT VALUE record::id(id)[0] FROM profileLease),
			history: (SELECT VALUE place FROM playHistory)
		};
		LET $delta=NULL; LET $score=4; LET $expected=NULL; LET $serialised="4";
		LET $launch="old"; LET $store=[42,"standard","global","data"]; LET $entry="key";
		${sql("write")}
		LET $launch="new";
		${sql("../places/serverTicket")}
		RETURN $place.storeLaunch;
	`)
		expect(rows.filter(row => typeof row === "boolean")).toEqual([
			true,
			true,
		])
		expect(rows).toContainEqual([0, 0, 0, 0, 0, null, null, null])
		expect(rows).toContainEqual({ error: "Inactive launch" })
		expect(rows).toContainEqual({
			history: ["place:42"],
			leases: [43],
			profiles: [43],
			stores: [43, 43],
		})
		expect(rows.at(-1)).toBe("new")
	}
)

test.skipIf(!surreal)(
	"a failed session archive rolls back both kinds of saves and their quotas",
	() => {
		const rows = runQueries(`${setup}
			DEFINE FUNCTION OVERWRITE fn::endSessions($sessions: array<record<playing>>, $replaced: bool) {
				THROW "archive unavailable";
			};
			${sql("purge")}
			RETURN [$place.storeLaunch, $place.storeKeys, $place.profileCount, $place.purgeToken = $purgeId,
				array::len(SELECT * FROM dataStoreEntry), array::len(SELECT * FROM playerProfile),
				array::len(SELECT * FROM profileLease)];
		`)
		expect(
			rows.some(row => String(row).includes("archive unavailable"))
		).toBe(true)
		expect(rows.at(-1)).toEqual(["old", 2, 1, true, 4, 2, 2])
	}
)

test.skipIf(!surreal)(
	"expired and cancelled purges cannot erase data or unlock a later purge",
	() => {
		const rows = runQueries(`${setup}
		UPDATE $place SET purgeUntil=time::now()-1s;
		${sql("purge")}
		${sql("reservePurge")}
		${sql("cancelPurge")}
		${sql("purge")}
		RETURN $place.purgeToken != NONE AND $place.purgeToken != $purgeId;
		LET $purgeId = $place.purgeToken;
		${sql("cancelPurge")}
		${sql("purge")}
		RETURN [$place.purgeToken,$place.storeLaunch,$place.storeKeys,array::len(SELECT * FROM playerProfile)];
	`)
		expect(rows.filter(row => typeof row === "boolean")).toEqual([
			false,
			false,
			true,
			false,
		])
		expect(rows.at(-1)).toEqual([null, "old", 2, 2])
	}
)
