import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal, userVisibility } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init").replaceAll("\r\n", "\n")
const playing = init.slice(
	init.indexOf("DEFINE TABLE OVERWRITE playing "),
	init.indexOf("DEFINE TABLE OVERWRITE recentlyWorn ")
)
const notify = /DEFINE FUNCTION OVERWRITE fn::notify\(.+?\n\};/s.exec(init)?.[0]
const table = (name: string): string => {
	const start = init.indexOf(`DEFINE TABLE OVERWRITE ${name} `)
	return init.slice(start, init.indexOf("\n\n", start))
}
const setup = `
${playing}
${userVisibility}
${notify}
${table("friends")}
${table("request")}
${table("notification")}
${table("moderation")}
CREATE place:1 SET deleted=false,runtimeTicket="run",storeLaunch="launch";
CREATE user:a SET username="Alice";
CREATE user:b SET username="Bob";
RELATE user:a->playing:alice->place:1 SET valid=false,claimed=time::now(),joined=time::now(),profileLaunch=crypto::sha256("launch");
RELATE user:b->playing:bob->place:1 SET valid=false,claimed=time::now(),joined=time::now(),profileLaunch=crypto::sha256("launch");
LET $place=place:1;
LET $serverTicket="run";
LET $actor=playing:alice;
LET $target=playing:bob;
`
const change = (action: string, version = '"-"'): string => `
LET $action="${action}";
LET $version=${version};
${sql("../social/gameFriends")}`
const incoming = "record::id((SELECT VALUE id FROM request)[0])"
const friendship = "record::id((SELECT VALUE id FROM friends)[0])"
const reverse = "LET $actor=playing:bob; LET $target=playing:alice;"

test.skipIf(!surreal)(
	"sync includes pending requests and joined accounts only",
	() => {
		const rows =
			runQueries(`${setup} RELATE user:b->request:pending->user:a;
	CREATE user:d SET username="Dee";
	RELATE user:d->request:outside->user:a;
	CREATE user:c SET username="Cee";
	RELATE user:c->playing->place:1 SET claimed=time::now();
	${sql("friendPlayers")}`)
		const snapshot = rows.at(-1)
		if (!Array.isArray(snapshot)) throw new Error("Missing player snapshot")
		expect(snapshot[0]).toHaveLength(2)
		expect(snapshot[2]).toEqual([
			{ account: "b", state: "incoming", version: "pending" },
		])
		expect(snapshot[5]).toBe("a")
	}
)
test.skipIf(!surreal)(
	"duplicate sends, stale declines and cancellations never change a friendship",
	() => {
		const rows = runQueries(`${setup}
	${change("send")} ${change("send")}
	LET $pending=${incoming};
	${reverse}
	${change("accept", "$pending")}
	${change("decline", "$pending")}
	${change("cancel", "$pending")}
	RETURN count(SELECT * FROM friends);
	${change("unfriend", friendship)}
	RETURN count(SELECT * FROM friends);`)
		expect(rows.filter(x => x === "ok")).toHaveLength(3)
		expect(rows.filter(x => x === "stale")).toHaveLength(3)
		expect(rows).toContain(1)
		expect(rows.at(-1)).toBe(0)
	}
)
test.skipIf(!surreal)(
	"a cancelled or replaced request cannot be accepted",
	() => {
		const rows = runQueries(`${setup}
	${change("send")} LET $old=${incoming};
	${change("cancel", "$old")} ${change("send")}
	${reverse} ${change("accept", "$old")}
	${change("decline", incoming)}
	RETURN count(SELECT * FROM request);
	RETURN count(SELECT * FROM friends);`)
		expect(rows).toContain("stale")
		expect(rows.filter(x => x === "ok")).toHaveLength(4)
		expect(rows.slice(-2)).toEqual([0, 0])
	}
)
test.skipIf(!surreal)(
	"both players must be admitted, active and unmoderated in the same current server",
	() => {
		for (const condition of [
			"UPDATE playing:bob SET joined=NONE;",
			"UPDATE playing:alice SET ping=time::now()-1h;",
			'RELATE user:a->moderation->user:b SET active=true,note="test",type="Ban",timeEnds=time::now()+1h;',
			'LET $serverTicket="old";',
			"LET $target=playing:alice;",
			"LET $place=place:2;",
		]) {
			const rows = runQueries(`${setup} ${condition} ${change("send")}`)
			expect(rows.at(-2)).toBe("denied")
		}
	},
	15000
)
test.skipIf(!surreal)(
	"game actions preserve presence and cannot sync after expiry",
	() => {
		const rows = runQueries(`${setup}
	LET $before = SELECT id, ping, claimed, joined, valid FROM playing ORDER BY id;
	${change("send")}
	RETURN $before = (SELECT id, ping, claimed, joined, valid FROM playing ORDER BY id);
	UPDATE playing:alice SET ping=time::now()-1h;
	${sql("friendPlayers")}`)
		expect(rows).toContain("ok")
		expect(rows).toContain(true)
		expect(rows.at(-1)).toBeNull()
	}
)
test.skipIf(!surreal)(
	"the 200 friend limit applies on both send and accept",
	() => {
		const rows = runQueries(`${setup}
	FOR $n IN 0..200 { LET $u=type::record("user",<string>$n); CREATE $u; RELATE user:b->friends->$u; };
	${change("send")} RELATE user:a->request->user:b; ${reverse} ${change("accept", incoming)}`)
		expect(rows.filter(x => x === "full")).toHaveLength(2)
	}
)
