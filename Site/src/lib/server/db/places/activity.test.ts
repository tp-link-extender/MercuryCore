import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal, userVisibility } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)

test.skipIf(!surreal)(
	"visits count admissions, friends count once, and playtime stops at the last ping",
	() => {
		const rows = runQueries(`
		${userVisibility}
		LET $place = place:1;
		LET $user = user:a;
		DEFINE TABLE playHistory;
		LET $since = d'2026-01-05T00:00:00Z';
		CREATE place:1 SET clientVersion=2016;
		CREATE user:a, user:b, user:c, user:d, user:e, user:f;
		${sql("activity")}
		RELATE user:a->friends->user:b;
		RELATE user:c->friends->user:a;
		RELATE user:a->friends->user:d;
		RELATE user:a->friends->user:e;
		RELATE user:a->friends->user:f;
		RELATE user:a->moderation->user:d SET active=true;
		UPDATE user SET username=record::id(id);
		CREATE playHistory SET place=$place,user=$user,joined=$since-1m,ping=$since+2m;
		CREATE playHistory SET place=$place,user=$user,joined=$since-3d,ping=$since-2d;
		CREATE playHistory SET place=$place,user=user:b,joined=$since;
		CREATE playHistory SET place=$place,user=user:d,joined=$since;
		RELATE user:a->playing->place:1 SET joined=$since+4m,ping=$since+7m;
		RELATE user:b->playing->place:1 SET joined=$since;
		RELATE user:c->playing->place:1 SET joined=$since;
		RELATE user:e->playing->place:1 SET joined=$since;
		RELATE user:f->playing->place:1 SET joined=$since;
		RELATE user:a->playing->place:1 SET claimed=$since;
		CREATE playHistory SET place=$place,user=$user,claimed=$since;
		CREATE playHistory SET place=place:2,user=$user,joined=$since,ping=$since+1h;
		${sql("activity")}
	`)
		expect(rows.at(-1)).toEqual({
			friendCount: 4,
			friends: [{ username: "b" }, { username: "c" }, { username: "e" }],
			minutes: 5,
			visits: 9,
		})
		expect(rows).toContainEqual({
			friendCount: 0,
			friends: [],
			minutes: 0,
			visits: 0,
		})
	}
)

test.skipIf(!surreal)(
	"recommendations exclude this place, private games and deleted games",
	() => {
		const rows = runQueries(`
		LET $place = place:1;
		CREATE place:1, place:2, place:3, place:4, place:5 SET clientVersion=2016, privateServer=false, deleted=false;
		UPDATE place:2 SET privateServer=true;
		UPDATE place:3 SET deleted=true;
		UPDATE place:4 SET clientVersion=2013;
		${sql("recommended")}
	`)
		expect(rows.at(-1)).toMatchObject([{ id: 5 }, { id: 4 }])
	}
)

test.skipIf(!surreal)(
	"archiving sessions keeps the visit total and rounds only the combined time",
	() => {
		const init = sql("../../init")
		const schema = init.slice(
			init.indexOf("DEFINE TABLE OVERWRITE playing "),
			init.indexOf("DEFINE TABLE OVERWRITE recentlyWorn ")
		)
		const rows = runQueries(`
		${schema}
		${userVisibility}
		CREATE place:1;
		CREATE user:me;
		LET $user = user:me;
		LET $place = place:1;
		LET $since = time::now() - 1h;
		RELATE user:me->playing:first->place:1 SET valid=false,claimed=$since,joined=$since,ping=$since+30500ms;
		fn::endSessions([playing:first], true);
		RELATE user:me->playing:second->place:1 SET valid=false,claimed=$since+1m,joined=$since+1m,ping=$since+1m+29500ms;
		${sql("activity")}
		fn::endSessions([playing:second], false);
		${sql("activity")}
	`)
		expect(rows.at(-1)).toMatchObject({ minutes: 1, visits: 2 })
		expect(rows.at(-3)).toEqual(rows.at(-1))
	}
)
