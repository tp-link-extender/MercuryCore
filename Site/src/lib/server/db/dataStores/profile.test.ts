import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const schema = init.slice(
	init.indexOf("DEFINE TABLE OVERWRITE playerProfile"),
	init.indexOf("DEFINE TABLE OVERWRITE dataStoreEntry")
)
const profile = sql("profile")
const setup = `
${schema}
DEFINE TABLE playHistory SCHEMALESS; CREATE place:42 SET deleted=false, storeLaunch="first" RETURN NONE;
CREATE playing:one SET active=true, profileLaunch=crypto::sha256("first"), ping=time::now(), joined=time::now()-1m, in=user:alice, out=place:42 RETURN NONE;
LET $sequence=0; LET $ticket="one"; LET $id=42; LET $account="alice"; LET $player=123; LET $sessionHash="A"; LET $launch="first"; LET $xml="saved";
`
test.skipIf(!surreal)(
	"profiles fence stale writes and preserve a newer user's session",
	() => {
		const results = runQueries(`${setup}
${profile}
LET $sequence=2; ${profile}
LET $sequence=1; ${profile}
LET $sequence=3; LET $player=999; ${profile}
LET $player=123; LET $launch="wrong"; ${profile}
LET $launch="first"; LET $id=43; ${profile}
LET $id=42; LET $sequence=0; ${profile}
CREATE playing:two SET active=true, profileLaunch=crypto::sha256("first"), ping=time::now(), joined=time::now(), in=user:alice, out=place:42 RETURN NONE;
LET $ticket="two"; LET $sessionHash="B"; ${profile}
LET $ticket="one"; LET $sessionHash="A"; LET $sequence=4; ${profile}
SELECT VALUE xml FROM playerProfile;
`)
		expect(
			results.filter(
				x => x != null && (!Array.isArray(x) || x.length > 0)
			)
		).toEqual([
			{ data: "<Table></Table>" },
			{ data: "" },
			{ error: "Stale profile" },
			{ error: "Stale profile" },
			{ error: "Inactive profile" },
			{ error: "Inactive profile" },
			{ error: "Invalid join" },
			{ data: "saved" },
			{ error: "Stale profile" },
			["saved"],
		])
	}
)
test.skipIf(!surreal)(
	"account isolation, quota enforcement and leave grace",
	() => {
		const rows = runQueries(`${setup}
	${profile}
	LET $sequence=1;
	CREATE playHistory:one SET user=user:alice,place=place:42,joined=time::now()-1m,ping=time::now() RETURN NONE;
	DELETE playing:one RETURN NONE;
	${profile}
	LET $sequence=2;
	UPDATE playHistory:one SET ping=time::now()-100s RETURN NONE;
	${profile}
	CREATE playing:other SET active=true, profileLaunch=crypto::sha256("first"), ping=time::now(),joined=time::now(),in=user:bob,out=place:42 RETURN NONE;
	LET $ticket="other"; LET $sequence=0; LET $sessionHash="other";
	${profile}
	LET $account="bob";
	UPDATE place:42 SET profileCount=100000 RETURN NONE;
	${profile}
	LET $sequence=1;
	${profile}
	UPDATE place:42 SET profileCount=1 RETURN NONE;
	UPDATE place:42 SET profileBytes=268435456 RETURN NONE;
	LET $sequence=1; LET $xml=string::repeat("x",100);
	${profile}
	UPDATE place:42 SET deleted=true RETURN NONE;
	${profile}
	SELECT VALUE xml FROM playerProfile ORDER BY xml;
`)
		expect(
			rows.filter(x => x != null && (!Array.isArray(x) || x.length > 0))
		).toEqual([
			{ data: "<Table></Table>" },
			{ data: "" },
			{ error: "Inactive profile" },
			{ error: "Invalid join" },
			{ data: "<Table></Table>" },
			{ error: "Storage quota exceeded" },
			{ error: "Storage quota exceeded" },
			{ error: "Inactive profile" },
			["saved"],
		])
	}
)

test.skipIf(!surreal)(
	"unused and cleared profiles consume no quota, retries require identical XML",
	() => {
		const rows = runQueries(`${setup}
${init.slice(init.indexOf("DEFINE EVENT OVERWRITE retireProfiles"), init.indexOf("DEFINE TABLE OVERWRITE playing "))}
${profile}
LET $sequence=1; LET $xml="<Table></Table>"; ${profile}
SELECT VALUE xml FROM playerProfile;
RETURN place:42.profileCount ?? 0;
LET $sequence=2; LET $xml="real"; ${profile}
${profile}
LET $xml="other"; ${profile}
LET $sequence=3; LET $xml="real"; ${profile}
RETURN [place:42.profileCount,place:42.profileBytes,place:42.storeRevision];
LET $sequence=4; LET $xml="<Table></Table>"; ${profile}
${profile}
RETURN [place:42.profileCount,place:42.profileBytes];
LET $sequence=2; LET $xml="old"; ${profile}
SELECT VALUE xml FROM playerProfile;
UPDATE place:42 SET storeLaunch="second" RETURN NONE;
SELECT VALUE sequence FROM profileLease;
`)
		expect(
			rows.filter(x => x != null && (!Array.isArray(x) || x.length > 0))
		).toEqual([
			{ data: "<Table></Table>" },
			{ data: "" },
			0,
			{ data: "" },
			{ data: "" },
			{ error: "Stale profile" },
			{ data: "" },
			[1, 4, 2],
			{ data: "" },
			{ data: "" },
			[0, 0],
			{ error: "Stale profile" },
		])
	}
)

test.skipIf(!surreal)(
	"first-time visitors use temporary leases without consuming either storage quota",
	() => {
		const visitors = Array.from(
			{ length: 32 },
			(_, i) => `
CREATE playing:v${i} SET active=true, profileLaunch=crypto::sha256("first"), joined=time::now(), ping=time::now(), in=user:v${i}, out=place:42 RETURN NONE;
LET $account="v${i}"; LET $ticket=$account; LET $sessionHash=$account;
${profile}`
		).join("\n")
		const results = runQueries(`${setup}
${init.slice(init.indexOf("DEFINE EVENT OVERWRITE retireProfiles"), init.indexOf("DEFINE TABLE OVERWRITE playing "))}
UPDATE place:42 SET storeBytes=23, storeKeys=2 RETURN NONE;
${visitors}
RETURN [array::len(SELECT id FROM profileLease),array::len(SELECT id FROM playerProfile),place:42.profileCount ?? 0,place:42.profileBytes ?? 0,place:42.storeBytes,place:42.storeKeys];
UPDATE place:42 UNSET storeLaunch RETURN NONE;
RETURN array::len(SELECT id FROM profileLease);
`)
		expect(
			results
				.filter(x => x != null && (!Array.isArray(x) || x.length > 0))
				.slice(-2)
		).toEqual([[32, 0, 0, 0, 23, 2], 0])
	}
)

for (const engine of ["Studio", "RCC"])
	test.skipIf(!surreal)(
		`admission uses the current ${engine} credential, with 90s grace only for saves`,
		() => {
			const year = engine === "Studio" ? 2013 : 2016
			const table = init.indexOf("DEFINE TABLE OVERWRITE playing ")
			const full = init.indexOf("DEFINE FUNCTION OVERWRITE fn::placeFull")
			const results = runQueries(`
${schema}
${init.slice(table, init.indexOf("DEFINE FUNCTION OVERWRITE fn::tidySessions"))}
${init.slice(full, init.indexOf("\n};", full) + 3)}
CREATE user:alice SET permissionLevel=1, username="alice" RETURN NONE;
CREATE place:42 SET deleted=false,storeLaunch="first",clientVersion=${year},maxPlayers=0 RETURN NONE;
RELATE user:alice->playing:one->place:42 SET claimed=time::now(),valid=false,connection="peer",engine=${year},profileLaunch=crypto::sha256("first") RETURN NONE;
LET $playing=playing:one; LET $account=user:alice; LET $username="alice"; LET $place=place:42;
LET $connection="peer"; LET $year=${year}; LET $launch="wrong";
${sql("../playing/joinConsume")}
RETURN playing:one.admitted=NONE;
LET $launch="first";
${sql("../playing/joinConsume")}
${sql("../playing/config")}
LET $confirm=true;
${sql("../playing/lease")}
LET $sequence=0; LET $ticket="one"; LET $id=42; LET $account="alice"; LET $player=123; LET $sessionHash="A"; LET $launch="second"; LET $xml="saved";
UPDATE place:42 SET storeLaunch="second" RETURN NONE;
${profile}
UPDATE place:42 SET storeLaunch="first" RETURN NONE; LET $launch="first";
UPDATE playing:one SET ping=time::now()-36s RETURN NONE;
${profile}
UPDATE playing:one SET ping=time::now() RETURN NONE;
${profile}
UPDATE playing:one SET ping=time::now()-36s RETURN NONE; LET $sequence=1;
${profile}
UPDATE playing:one SET ping=time::now()-91s RETURN NONE; LET $sequence=2;
${profile}
`)
			expect(results).toContain(true)
			expect(
				results.filter(x => x != null && !Array.isArray(x)).slice(-5)
			).toEqual([
				{ error: "Inactive profile" },
				{ error: "Inactive profile" },
				{ data: "<Table></Table>" },
				{ data: "" },
				{ error: "Inactive profile" },
			])
		}
	)
