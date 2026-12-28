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
const updateText = sql("updateNoteText")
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
	LET $song = { id: 42, title: "Song", artist: "Artist", artwork: "https://is1-ssl.mzstatic.com/example.jpg", url: "https://music.apple.com/example", preview: "https://audio-ssl.itunes.apple.com/example" };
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
				{
					note: {
						song: {
							artwork: "https://is1-ssl.mzstatic.com/example.jpg",
							id: 42,
							title: "Song",
						},
						text: "Private note",
					},
				},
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
	"text edits keep only the current unexpired song on the author's Note",
	() => {
		const results = runQueries(`
		${setup}
		LET $text = "Edited";
		LET $track = 42;
		${updateText}
		${profile}
		LET $text = "Rejected";
		LET $track = 43;
		${updateText}
		LET $track = 42;
		UPDATE $note SET expires = time::now() - 1s;
		${updateText}
		SELECT text, song.id AS track, expires < time::now() AS expired FROM $note;
		`)
		expect(results.at(-9)).toEqual(["profileNote:owner"])
		expect(results.at(-8)).toMatchObject([
			{ note: { song: { id: 42, title: "Song" }, text: "Edited" } },
		])
		expect(results.at(-5)).toEqual([])
		expect(results.at(-2)).toEqual([])
		expect(results.at(-1)).toEqual([
			{ expired: true, text: "Edited", track: 42 },
		])
	}
)

test.skipIf(!surreal)(
	"an explicit rating is saved with the song and cleared on replacement",
	() => {
		const results = runQueries(`
		${setup}
		LET $original = $song;
		LET $song = object::extend($original, { id: 43, explicit: true });
		${save}
		${profile}
		LET $song = $original;
		${save}
		${profile}
	`)
		expect(results.at(-4)).toMatchObject([
			{ note: { song: { explicit: true, id: 43 } } },
		])
		expect(results.at(-1)).toMatchObject([{ note: { song: { id: 42 } } }])
		expect(JSON.stringify(results.at(-1))).not.toContain('"explicit":true')
	}
)

test.skipIf(!surreal)(
	"a song can stand alone, be removed, and never leave a blank Note",
	() => {
		const results = runQueries(`
		${setup}
		LET $text = "";
		${save}
		${profile}
		LET $song = NULL;
		LET $text = "Text only";
		${save}
		${profile}
		LET $text = "";
		${save}
		${profile}
	`)
		expect(results.at(-8)).toMatchObject([
			{ note: { song: { id: 42 }, text: "" } },
		])
		for (const index of [-4, -1])
			expect(results.at(index)).toMatchObject([
				{ note: { song: null, text: "Text only" } },
			])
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
