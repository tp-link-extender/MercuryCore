import { expect, test } from "bun:test"
import { oneEquippable, packageWearable } from "../../../character.ts"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init").replaceAll("\r\n", "\n")
function table(name: string): string {
	const start = init.indexOf(`DEFINE TABLE OVERWRITE ${name} `)
	return init.slice(start, init.indexOf("\n\n", start))
}
const setup = `
${table("wearing")}
${table("recentlyWorn")}
${table("outfit")}
${table("render")}
LET $user=user:tester;
LET $account=$user;
CREATE user:tester SET bodyColours={Head:18},usernameLower="tester";
CREATE user:other;
LET $inventory=[asset:1,asset:2,asset:3,asset:4];
FOR $item IN $inventory { CREATE $item SET type=8,visibility="Visible" };
LET $oneEquippable=${JSON.stringify(oneEquippable)};
LET $username="tester";
LET $owned=[1,2,3,4];
LET $wearable=${JSON.stringify(packageWearable)};
LET $outfit=NONE;
LET $name="Fit";
LET $image="png";
`
const put = (n: number): string =>
	`LET $asset=asset:${n}; LET $children=[$asset]; ${sql("equip")}`
const render = `
LET $relativeId="tester";
LET $renderType="Avatar";
LET $automatic=false;
LET $downloadHash=NONE;
LET $fileVersion=NULL;
${sql("../renders/create")}
LET $render=$account.avatarTask;
LET $version=record::id($render);
LET $model=true;
`
const current = `${render} ${sql("../renders/avatar")}`
const save = `${current} ${sql("save")} LET $outfit=(SELECT VALUE id FROM outfit)[0];`
const worn = "SELECT VALUE record::id(out) FROM $user->wearing;"

test.skipIf(!surreal)(
	"preview reads the current colours and approved equipment without changing the avatar",
	() => {
		const values = runQueries(`${setup} ${put(1)} ${put(2)} ${current}
		UPDATE asset:2 SET visibility = "Moderated";
		${sql("preview")}
		RETURN $user.avatarRender = $version AND $user.avatarTask = $render;
		${worn}`)
		expect(values.at(-3)).toMatchObject([
			{ bodyColours: { Head: 18 }, worn: [{ id: 1, type: 8 }] },
		])
		expect(values.at(-2)).toBe(true)
		expect(values.at(-1)).toEqual(expect.arrayContaining([1, 2]))
	}
)

test.skipIf(!surreal)(
	"each single-item slot keeps only the newest item",
	() => {
		const swaps = oneEquippable.map(
			type => `
		UPDATE asset:1,asset:2 SET type=${type};
		${put(1)} ${put(2)}
		RETURN { slot: ${type}, items: (SELECT VALUE record::id(out) FROM $user->wearing) };
	`
		)
		const result = runQueries(`${setup} ${swaps.join(" ")}`)
		expect(
			result.filter(
				row => row && typeof row === "object" && "slot" in row
			)
		).toEqual(oneEquippable.map(slot => ({ items: [2], slot })))
	}
)

test.skipIf(!surreal)(
	"packages replace matching slots and preserve other clothing",
	() => {
		const result = runQueries(`${setup}
		UPDATE asset:1,asset:2 SET type=17;
		UPDATE asset:3 SET type=11;
		UPDATE asset:4 SET type=2;
		${put(1)} ${put(4)}
		CREATE asset:9 SET type=32; LET $asset=asset:9;
		LET $children=[asset:2,asset:3]; ${sql("equip")} ${worn}`)
		expect((result.at(-1) as number[]).sort()).toEqual([2, 3, 4])
	}
)

test.skipIf(!surreal)(
	"duplicate heads in a package or outfit leave the current appearance intact",
	() => {
		const result = runQueries(`${setup}
		UPDATE asset:1,asset:2 SET type=17;
		${put(3)} ${save}
		CREATE asset:9 SET type=32; LET $asset=asset:9;
		LET $children=[asset:1,asset:2]; ${sql("equip")} ${worn}
		UPDATE $outfit SET items=[1,2] RETURN NONE;
		${sql("wear")} ${worn}`)
		expect(result.filter(row => row === false)).toHaveLength(2)
		expect(result.at(-1)).toEqual([3])
	}
)

test.skipIf(!surreal)(
	"a fourth hat replaces the oldest and recent history includes removed items",
	() => {
		const result =
			runQueries(`${setup} ${put(1)} ${put(2)} ${put(3)} ${put(4)}
	LET $assets=$inventory; LET $allowedTypes=[8]; ${sql("wardrobe")} ${sql("appearance")} ${worn}`)
		expect(result.at(-4)).toMatchObject([
			{ id: 4 },
			{ id: 3 },
			{ id: 2 },
			{ id: 1 },
		])
		expect(result.at(-3)).toHaveLength(3)
		expect(result.at(-2)).toHaveLength(4)
		expect((result.at(-1) as number[]).sort()).toEqual([2, 3, 4])
	}
)
test.skipIf(!surreal)("a newer equip invalidates a pending render", () => {
	const result = runQueries(
		`${setup} ${render} ${put(2)} ${sql("../renders/avatar")}`
	)
	expect(result.at(-2)).toMatchObject({ published: false })
})
test.skipIf(!surreal)(
	"wearing a saved outfit restores its items and colours together",
	() => {
		const result = runQueries(`${setup} ${put(1)} ${save} ${put(2)}
	UPDATE $user SET bodyColours.Head=21; ${sql("wear")} ${worn} RETURN $user.bodyColours.Head;`)
		expect(result.slice(-2)).toEqual([[1], 18])
	}
)
test.skipIf(!surreal)(
	"a lost item, a moderated item, and another user's outfit cannot replace current clothing",
	() => {
		for (const change of [
			"LET $owned=[];",
			"UPDATE asset:1 SET visibility='Moderated';",
			"UPDATE $outfit SET owner=user:other;",
		]) {
			const result = runQueries(
				`${setup} ${put(1)} ${save} ${put(2)} ${change} ${sql("wear")} ${worn}`
			)
			expect(result.at(-3)).toBe(false)
			expect((result.at(-1) as number[]).sort()).toEqual([1, 2])
		}
	}
)
test.skipIf(!surreal)(
	"saving cannot pair a stale thumbnail with a new appearance",
	() => {
		const result = runQueries(
			`${setup} ${current} ${put(2)} ${sql("save")} ${sql("outfits")}`
		)
		expect(result.at(-3)).toBe(false)
		expect(result.at(-1)).toEqual([])
	}
)

test.skipIf(!surreal)(
	"a legacy avatar has no model until its first version is published",
	() => {
		const avatar = sql("../appearance/userId")
		const result = runQueries(`${setup} ${avatar} ${current} ${avatar}`)
		expect(result.at(-1)).toMatchObject([
			{ account: "tester", current: true, model: true },
		])
		expect(
			result.find(
				row => Array.isArray(row) && row[0]?.account === "tester"
			)
		).toMatchObject([{ current: false }])
	}
)

test.skipIf(!surreal)(
	"a saved thumbnail is private, follows the outfit version, and survives a rename",
	() => {
		const result = runQueries(`${setup} ${put(1)} ${save}
		LET $version=time::millis($outfit.updated);
		LET $name="Renamed"; LET $action="rename"; ${sql("edit")}
		${sql("thumbnail")}
		LET $user=user:other; ${sql("thumbnail")} ${sql("edit")}
		RETURN $outfit.name;`)
		expect(result.at(-1)).toBe("Renamed")
		expect(result.at(-2)).toEqual([])
		expect(result.at(-3)).toEqual([])
		expect(result.at(-5)).toEqual(["png"])
	}
)

test.skipIf(!surreal)(
	"a package keeps hats that fit and displaces only the oldest excess hat",
	() => {
		const bundle = `CREATE asset:9 SET type=32;LET $asset=asset:9;LET $children=[asset:3];${sql("equip")}`
		const result = runQueries(
			`${setup} ${put(1)} ${put(2)} ${bundle} LET $priorHats=(SELECT VALUE record::id(out) FROM $user->wearing); ${put(4)} RETURN $priorHats; ${worn}`
		)
		expect((result.at(-2) as number[]).sort()).toEqual([1, 2, 3])
		expect((result.at(-1) as number[]).sort()).toEqual([2, 3, 4])
	}
)

test.skipIf(!surreal)(
	"repeated equips retain only the latest history entry per item",
	() => {
		const result = runQueries(
			`${setup} ${put(1)} ${put(2)} ${put(1)} SELECT VALUE record::id(out) FROM $user->recentlyWorn;`
		)
		expect((result.at(-1) as number[]).sort()).toEqual([1, 2])
	}
)

const purgeSetup = `${setup} DEFINE FUNCTION fn::auditLog($action:string,$note:string,$user:record<user>){RETURN true;};
	DEFINE TABLE comment; DEFINE TABLE createdComment; DEFINE TABLE commentLink;
	DEFINE TABLE likes; DEFINE TABLE dislikes; DEFINE TABLE imageAsset; DEFINE TABLE notification;
	LET $note="removed"; LET $imageAsset=asset:0; LET $asset=asset:1;`

test.skipIf(!surreal)(
	"purging an unworn item does not schedule any new renders",
	() => {
		const result = runQueries(
			`${purgeSetup} ${sql("../catalog/purge")} RETURN record::exists(asset:1);`
		)
		expect(result.at(-3)).toEqual([])
		expect(result.at(-1)).toBe(false)
	}
)

test.skipIf(!surreal)(
	"purging an equipped asset invalidates its published render and pending replacement",
	() => {
		const result =
			runQueries(`${purgeSetup} ${put(1)} ${current} ${render} ${sql("../catalog/purge")}
	${sql("../renders/avatar")}
	${worn} RETURN $user.avatarRender IS NONE;`)
		expect(result.at(-10)).toMatchObject([{ account: "tester" }])
		expect(result.at(-4)).toMatchObject({ published: false })
		expect(result.slice(-2)).toEqual([[], true])
	}
)

test.skipIf(!surreal)(
	"headshots wait only for an active render and use its version after publication",
	() => {
		const avatar = sql("../appearance/userId")
		const rows = runQueries(`${setup} ${render} ${avatar}
			${sql("../renders/avatar")} ${avatar}`)
		const published = rows.at(-1) as { version: string }[]
		expect(published[0].version).toBeString()
		expect(published[0]).toMatchObject({ current: true, pending: null })
		expect(rows).toContainEqual([
			expect.objectContaining({
				account: "tester",
				current: false,
				pending: published[0].version,
			}),
		])
	}
)
