import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal, userVisibility } from "../testDatabase.ts"

// The test shell takes the query as a single line, so comments have to go
const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#[^\n]*/g,
		""
	)

const post = (
	id: string,
	category: string,
	minute: number,
	fields = ""
): string => `
	CREATE comment:${id} SET
		author = { status: "Offline", username: "a" },
		content = [{ text: "${id}", updated: time::now() }],
		created = d'2026-01-01T00:0${minute}:00Z',
		pinned = false,
		score = 0,
		type = ["forum", "${category}"],
		visibility = "Visible"
		${fields};
`

const setup = `
	${userVisibility}
	DEFINE FUNCTION fn::currentContent($thing: array) {
		RETURN (SELECT text, updated FROM $thing ORDER BY updated)[$].text
	};
	CREATE forumCategory:one SET name = "One", description = "First";
	CREATE forumCategory:two SET name = "Two", description = "Second";
	${post("old", "one", 1, ", score = 5")}
	${post("pin", "one", 2, ", pinned = true")}
	${post("new", "one", 3)}
	${post("gone", "one", 4, ', visibility = "Deleted"')}
	CREATE comment:reply SET type = ["forum", "one", "new"], visibility = "Visible", created = d'2026-01-01T00:09:00Z';
`

test.skipIf(!surreal)(
	"categories show their newest visible post and how many they have",
	() => {
		const categories = runQueries(`${setup} ${sql("categories")}`).at(-1)
		expect(categories).toEqual([
			{
				description: "First",
				latestPost: {
					author: { status: "Offline", username: "a" },
					currentContent: "new",
					id: "new",
				},
				name: "One",
				postCount: 3,
			},
			expect.objectContaining({ name: "Two", postCount: 0 }),
		])
	}
)

const categoryPage = (category: string, page: number): unknown[] =>
	runQueries(`
		${setup}
		LET $category = "${category}";
		LET $page = ${page};
		${sql("category")}
	`).slice(-2)

test.skipIf(!surreal)(
	"a category lists its visible posts, pinned first and then by score",
	() => {
		const [category, pages] = categoryPage("oNE", 1)
		expect(category).toMatchObject({
			name: "One",
			posts: [{ id: "pin" }, { id: "old" }, { id: "new" }],
		})
		expect(pages).toBe(1)
	}
)

test.skipIf(!surreal)(
	"empty pages, and missing categories, are told apart",
	() => {
		expect(categoryPage("One", 2)).toEqual([{ name: "One", posts: [] }, 1])
		expect(categoryPage("Three", 1)).toEqual([null, 1])
	}
)
