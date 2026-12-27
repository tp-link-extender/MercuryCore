import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)

const page = (asset: number): unknown =>
	runQueries(`
		DEFINE FUNCTION fn::currentContent($thing: array) {
			RETURN (SELECT text, updated FROM $thing ORDER BY updated)[$].text
		};
		DEFINE FUNCTION fn::getComments($comment: record<comment>, $depth: number, $user: record<user>) {
			RETURN SELECT record::id(id) AS id, $depth AS depth, $user AS viewer FROM $comment;
		};
		CREATE asset:1 SET name = "Item", type = 8, price = 15, originalPrice = 0, description = [{ text: "Text", updated: time::now() }];
		CREATE asset:2 SET name = "Quiet", type = 8, price = 10, description = [];
		CREATE comment:first SET type = ["asset", 1];
		CREATE comment:second SET type = ["asset", 1];
		CREATE comment:reply SET type = ["asset", 1, "first"];
		CREATE comment:elsewhere SET type = ["asset", 3];
		CREATE comment:status SET type = ["status"];
		LET $asset = asset:${asset};
		LET $user = user:viewer;
		${sql("page")}
	`).at(-1)

test.skipIf(!surreal)(
	"RTV uses the launch price, falling back to the Catalog price for older items",
	() => {
		expect(page(1)).toEqual([
			expect.objectContaining({ originalPrice: 0, price: 15 }),
		])
		expect(page(2)).toEqual([
			expect.objectContaining({ originalPrice: 10, price: 10 }),
		])
	}
)

test.skipIf(!surreal)("an asset is found with only its own comments", () => {
	expect(page(1)).toEqual([
		expect.objectContaining({
			comments: [
				{ depth: 1, id: "first", viewer: "user:viewer" },
				{ depth: 1, id: "second", viewer: "user:viewer" },
			],
			description: "Text",
			id: 1,
			name: "Item",
		}),
	])
})

test.skipIf(!surreal)(
	"an asset without comments, and a missing one, are told apart",
	() => {
		expect(page(2)).toEqual([
			expect.objectContaining({ comments: [], id: 2 }),
		])
		expect(page(9)).toEqual([])
	}
)
