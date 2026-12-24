import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

// The test shell takes the query as a single line, so comments have to go
const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#[^\n]*/g,
		""
	)

const votesAfter = (...actions: string[]): unknown =>
	runQueries(`
		DEFINE TABLE user SCHEMALESS;
		DEFINE TABLE place SCHEMALESS;
		DEFINE TABLE likes TYPE RELATION FROM user TO place ENFORCED;
		DEFINE FIELD id ON likes TYPE string;
		DEFINE TABLE dislikes TYPE RELATION FROM user TO place ENFORCED;
		DEFINE FIELD id ON dislikes TYPE string;
		CREATE user:a, user:b, place:1;
		RELATE user:b->likes->place:1;
		LET $user = user:a;
		LET $thing = place:1;
		${actions.map(sql).join("\n")}
		RETURN {
			dislikes: (SELECT VALUE record::id(id) FROM dislikes),
			likes: (SELECT VALUE record::id(id) FROM likes WHERE in = user:a),
			others: count(SELECT 1 FROM likes WHERE in = user:b)
		};
	`).at(-1)

// Likes made at the same moment only conflict, instead of each counting, when they have the same id
test.skipIf(!surreal)("a user's vote on something always has one id", () => {
	const liked = { dislikes: [], likes: ["a-place:1"], others: 1 }
	expect(votesAfter("like")).toEqual(liked)
	expect(votesAfter("like", "like")).toEqual(liked)
	expect(votesAfter("like", "unlike", "like")).toEqual(liked)
	expect(votesAfter("dislike", "dislike")).toEqual({
		dislikes: ["a-place:1"],
		likes: [],
		others: 1,
	})
})

test.skipIf(!surreal)("liking and disliking replace each other", () => {
	expect(votesAfter("dislike", "like")).toEqual({
		dislikes: [],
		likes: ["a-place:1"],
		others: 1,
	})
	expect(votesAfter("like", "dislike")).toEqual({
		dislikes: ["a-place:1"],
		likes: [],
		others: 1,
	})
	expect(votesAfter("like", "dislike", "undislike")).toEqual({
		dislikes: [],
		likes: [],
		others: 1,
	})
})
