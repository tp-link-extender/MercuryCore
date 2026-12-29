import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const schema = init.slice(
	init.indexOf("DEFINE TABLE OVERWRITE dataStoreEntry"),
	init.indexOf("DEFINE TABLE OVERWRITE banner")
)
const write = sql("write")
const read = sql("get")
const initial = `
	${schema}
	CREATE place:42 SET deleted=false, storeLaunch="first" RETURN NONE;
	CREATE place:43 SET deleted=false, storeLaunch="first" RETURN NONE;
	LET $launch="first";
	LET $keyLimit=100000;
	LET $byteLimit=268435456;
	LET $store=[42,"standard","global","inventory"];
	LET $entry="one";
	LET $keys=["one","two"];
	LET $serialised="4";
	LET $score=4;
	LET $board=NULL;
	LET $delta=NULL;
	LET $expected="";
`

test.skipIf(!surreal)(
	"conditional writes do not overwrite a changed value or another place",
	() => {
		const results = runQueries(`${initial}
		${write}
		LET $serialised="99"; LET $score=99;
		${write}
		${read}
		LET $expected="4";
		${write}
		LET $expected=NULL; LET $delta=-3;
		${write}
		${schema}
		${read}
		LET $store=[43,"standard","global","inventory"];
		${read}
		LET $store=[42,"standard","another","inventory"];
		${read}
	`)
		expect(results.filter(x => x != null).slice(2)).toEqual([
			{ data: "4" },
			{ currentValue: "4", error: "Conflict" },
			[{ entry: "one", serialised: "4" }],
			{ data: "99" },
			{ data: "96" },
			[{ entry: "one", serialised: "96" }],
			[],
			[],
		])
	}
)

test.skipIf(!surreal)(
	"increments reject non-integers and keep their exact serialised JSON",
	() => {
		const results = runQueries(`${initial}
		LET $score=NULL; LET $serialised='{"x":1}';
		${write}
		LET $expected=NULL; LET $delta=1;
		${write}
		${read}
	`)
		expect(results.filter(x => x != null).slice(2)).toEqual([
			{ data: '{"x":1}' },
			{ error: "Cannot increment a non-integer" },
			[{ entry: "one", serialised: '{"x":1}' }],
		])
	}
)

test.skipIf(!surreal)(
	"tied scores, inclusive bounds, and cursors work in both directions",
	() => {
		const results = runQueries(`${initial}
		LET $store=[42,"sorted","global","inventory"];
		LET $board="test"; LET $delta=8;
		${write}
		LET $entry="two"; ${write}
		LET $entry="three"; LET $delta=3; ${write}
		LET $minimum=3; LET $maximum=8; LET $limit=3;
		LET $cursor=NULL; LET $after="";
		${sql("sorted")}
		LET $cursor=8; LET $after="one";
		${sql("sortedDescending")}
		LET $minimum=8;
		${sql("sorted")}
	`)
		const a = { Target: "one", Value: 8 }
		const b = { Target: "two", Value: 8 }
		const c = { Target: "three", Value: 3 }
		expect(results.filter(Array.isArray).slice(2)).toEqual([
			[c, a, b],
			[b, c],
			[b],
		])
	}
)

test.skipIf(!surreal)(
	"storage charges UTF-8 bytes, counts old saves, and releases space on overwrite",
	() => {
		const results = runQueries(`${initial}
		CREATE dataStoreEntry:[42,"standard","global","inventory","old"] SET serialised="123" RETURN NONE;
		LET $byteLimit=8; LET $keyLimit=2; LET $expected=NULL; LET $score=NULL; LET $serialised='"猫"';
		${write}
		LET $serialised='"more"';
		${write}
		LET $serialised='1';
		${write}
		LET $entry="two";
		${write}
		SELECT storeBytes,storeKeys FROM ONLY place:42;
	`)
		expect(results.filter(x => x != null).slice(-5)).toEqual([
			{ data: '"猫"' },
			{ error: "Storage quota exceeded" },
			{ data: "1" },
			{ error: "Storage quota exceeded" },
			{ storeBytes: 4, storeKeys: 2 },
		])
	}
)

test.skipIf(!surreal)(
	"rotation, late retirement, shutdown and deletion fence reads and writes",
	() => {
		const results = runQueries(`${initial}
		LET $id=42;
		UPDATE place:42 SET storeLaunch="second" RETURN NONE;
		${write}
		${read}
		${sql("close")}
		LET $launch="second";
		${write}
		${sql("close")}
		LET $expected=NULL; LET $delta=1;
		${write}
		UPDATE place:42 SET storeLaunch="second", deleted=true RETURN NONE;
		${write}
		${read}
		SELECT VALUE serialised FROM dataStoreEntry;
	`)
		const denied = { error: "Inactive launch" }
		expect(
			results.filter(
				x => x != null && (!Array.isArray(x) || x.length > 0)
			)
		).toEqual([
			denied,
			denied,
			{ data: "4" },
			denied,
			denied,
			denied,
			["4"],
		])
	}
)

test.skipIf(!surreal)(
	"large Studio batches are bounded and sorted pages respect retirement",
	() => {
		const results = runQueries(`${initial}
	LET $keys=["1","2","3","4","5","6","7","8","9"];
	FOR $key IN $keys {
		CREATE type::record("dataStoreEntry", array::append($store, $key)) SET serialised=string::repeat("1", 262144) RETURN NONE;
	};
	${read}
	LET $launch="retired";
	LET $minimum=0; LET $maximum=1; LET $cursor=NULL; LET $after=""; LET $limit=1;
	${sql("sorted")}
	${sql("sortedDescending")}
	`)
		expect(results.filter(x => x != null).slice(-3)).toEqual([
			{ error: "Read budget exceeded" },
			{ error: "Inactive launch" },
			{ error: "Inactive launch" },
		])
	}
)
