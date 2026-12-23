import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const removeQuery = readFileSync(join(import.meta.dir, "remove.surql"), "utf8")

const remove = (user: string, moderate: boolean): unknown[] =>
	runQueries(
		`
		DEFINE TABLE auditLog SCHEMALESS;
		DEFINE FUNCTION fn::auditLog($action: string, $note: string, $user: record<user>) { CREATE auditLog SET action = $action, note = $note, user = $user; };
		CREATE user:author SET username = "Author";
		CREATE user:other SET username = "Other";
		CREATE comment:post SET visibility = "Visible", content = [{ text: "Hello" }];
		RELATE user:author->createdComment->comment:post;
		LET $comment = comment:post;
		LET $user = user:${user};
		LET $moderate = ${moderate};
		${removeQuery}
		SELECT VALUE visibility FROM comment;
		SELECT action, note, user FROM auditLog;
	`.replaceAll(/^\s*#.*$/gm, "")
	).slice(-4)

test.skipIf(!surreal)("a removal by a moderator is logged", () => {
	expect(remove("other", true)).toEqual([
		[1],
		null,
		["Moderated"],
		[
			{
				action: "Moderation",
				note: "Remove comment post by Author",
				user: "user:other",
			},
		],
	])
})

test.skipIf(!surreal)("authors delete their own comments without a log", () => {
	expect(remove("author", false)).toEqual([[1], null, ["Deleted"], []])
})

test.skipIf(!surreal)("users can't delete the comments of others", () => {
	expect(remove("other", false)).toEqual([[], null, ["Visible"], []])
})
