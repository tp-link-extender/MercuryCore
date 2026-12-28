import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal, userVisibility } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const schema = init.slice(
	init.indexOf("DEFINE TABLE OVERWRITE profileNote"),
	init.indexOf("DEFINE TABLE OVERWRITE recentlyWorn")
)
const current = /DEFINE FUNCTION OVERWRITE fn::currentContent\(.+?\n\};/s.exec(
	init
)?.[0]
const profile = sql("userPage")
const save = sql("saveNote")
const setup = `
	${schema}
	${userVisibility}
	${current}
	DEFINE TABLE moderation;
	CREATE user:owner SET username="Owner", usernameLower="owner", description=[];
	LET $username = "owner";
	LET $user = user:owner;
	LET $includeModerated = false;
	LET $note = profileNote:owner;
	LET $text = "Private note";
	LET $remove = false;
	${save}
`

test.skipIf(!surreal)(
	"only the author, friends, and current followers receive a Note",
	() => {
		const results = runQueries(`
		${setup}
		CREATE user:viewer SET username="Viewer", permissionLevel=5;
		${profile}
		LET $user = user:viewer;
		LET $includeModerated = true;
		${profile}
		RELATE user:owner->follows->user:viewer;
		${profile}
		RELATE user:viewer->follows->user:owner;
		${profile}
		DELETE follows WHERE in = user:viewer;
		${profile}
		RELATE user:owner->friends->user:viewer;
		${profile}
		DELETE friends;
		${profile}
		RELATE user:viewer->friends->user:owner;
		${profile}
	`)
		for (const index of [-16, -9, -5, -1])
			expect(results.at(index)).toMatchObject([
				{ note: { text: "Private note" } },
			])
		for (const index of [-13, -11, -7, -3]) {
			expect(results.at(index)).toMatchObject([{ note: null }])
			expect(JSON.stringify(results.at(index))).not.toContain(
				"Private note"
			)
		}
	}
)

test.skipIf(!surreal)(
	"Notes expire after 24 hours, can be replaced, and can be deleted",
	() => {
		const results = runQueries(`
		${setup}
		SELECT VALUE expires > time::now() + 23h59m AND expires <= time::now() + 24h FROM profileNote;
		UPDATE $note SET expires = time::now() - 1s;
		${profile}
		LET $text = "Replacement";
		${save}
		${profile}
		LET $remove = true;
		${save}
		SELECT * FROM profileNote;
	`)
		expect(results.at(-9)).toEqual([true])
		expect(results.at(-7)).toMatchObject([{ note: null }])
		expect(results.at(-4)).toMatchObject([
			{ note: { text: "Replacement" } },
		])
		expect(results.at(-1)).toEqual([])
	}
)
