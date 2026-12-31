import { expect, test } from "bun:test"
import { typeToNumber } from "#lib/assetTypes.ts"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const field = init.slice(
	init.indexOf("DEFINE FIELD OVERWRITE gearsEnabled ON place"),
	init.indexOf("DEFINE FIELD OVERWRITE iconVersion ON place")
)
const avatar = `
	CREATE user:alice SET usernameLower = "alice";
	LET $username = "Alice";
	LET $gear = ${typeToNumber.Gear};
	CREATE asset:1 SET type = ${typeToNumber.Hat};
	CREATE asset:2 SET type = $gear;
	RELATE user:alice->wearing->asset:1;
	RELATE user:alice->wearing->asset:2;
`
const hat = [{ wearing: [1] }]
const both = [{ wearing: expect.arrayContaining([1, 2]) }]

test.skipIf(!surreal)(
	"gear defaults off for existing and new games and follows the player's claimed ticket",
	() => {
		const rows = runQueries(`
			CREATE place:1;
			${field}
			CREATE place:2;
			RETURN [place:1.gearsEnabled, place:2.gearsEnabled];
			LET $place = place:2;
			LET $network = { gearsEnabled: true };
			${sql("../places/network")}
			${field}
			RETURN [place:1.gearsEnabled, place:2.gearsEnabled];

			${avatar}
			CREATE user:bob SET usernameLower = "bob";
			RELATE user:alice->playing:disabled->place:1 SET claimed = time::now();
			RELATE user:alice->playing:enabled->place:2 SET claimed = time::now();
			RELATE user:bob->playing:other->place:2 SET claimed = time::now();
			LET $playing = playing:disabled;
			${sql("wornAssets")}
			LET $playing = playing:enabled;
			${sql("wornAssets")}
			LET $playing = playing:other;
			${sql("wornAssets")}
			LET $playing = playing:missing;
			${sql("wornAssets")}
			LET $playing = NULL;
			${sql("wornAssets")}
		`)
		expect(rows).toContainEqual([false, false])
		expect(rows).toContainEqual([false, true])
		expect(rows.filter(Array.isArray).slice(-5)).toEqual([
			hat,
			both,
			hat,
			hat,
			both,
		])
	}
)

test.skipIf(!surreal)(
	"an unclaimed ticket excludes gear even when the game allows it",
	() => {
		const rows = runQueries(`
		${avatar}
		CREATE place:1 SET gearsEnabled = true;
		RELATE user:alice->playing:unclaimed->place:1;
		LET $playing = playing:unclaimed;
		${sql("wornAssets")}
	`)
		expect(rows.at(-1)).toEqual(hat)
	}
)

test.skipIf(!surreal)(
	"switching gear off removes it from a previously allowed session",
	() => {
		const rows = runQueries(`
		${avatar}
		${field}
		CREATE place:1;
		RELATE user:alice->playing:session->place:1 SET claimed = time::now();
		LET $playing = playing:session;
		LET $place = place:1;
		LET $network = { gearsEnabled: true };
		${sql("../places/network")}
		${sql("wornAssets")}
		LET $network = { gearsEnabled: false };
		${sql("../places/network")}
		${sql("wornAssets")}
	`)
		expect(rows).toContainEqual(both)
		expect(rows.at(-1)).toEqual(hat)
	}
)
