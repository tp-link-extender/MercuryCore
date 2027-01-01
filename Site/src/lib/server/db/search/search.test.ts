import { expect, test } from "bun:test"
import { catalogTabTypes, libraryTabTypes } from "../../../assetTypes.ts"
import { runQueries, sqlIn, surreal, userVisibility } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const suggestions = sql("suggestions")
const init = sql("../../init")
const usernameIndex = init.slice(
	init.indexOf("DEFINE ANALYZER IF NOT EXISTS usernameParts"),
	init.indexOf("LET $usernameCollisions")
)
const setup = `
	${userVisibility}
	DEFINE FIELD usernameLower ON user VALUE string::lowercase(username);
	DEFINE FIELD status ON user DEFAULT "Offline";
	LET $viewer = user:viewer;
	CREATE user:viewer SET username = "Taskmanager", status = "Online";
	${usernameIndex}
	CREATE user:blocked SET username = "Co";
	RELATE user:viewer->moderation->user:blocked SET active = true, type = "Ban";
	RELATE user:viewer->friends->user:blocked;
`

test.skipIf(!surreal)(
	"suggestions rank up to 4 visible friends from both directions ahead of a closer stranger",
	() => {
		const results = runQueries(`
		${setup}
		CREATE user:other SET username = "Cob";
		CREATE user:a SET username = "Acorn";
		CREATE user:b SET username = "Cobalt";
		CREATE user:c SET username = "Coww";
		CREATE user:d SET username = "Cody";
		CREATE user:e SET username = "Coconut";
		RELATE user:viewer->friends->user:a;
		RELATE user:b->friends->user:viewer;
		RELATE user:c->friends->user:viewer;
		RELATE user:viewer->friends->user:c;
		RELATE user:viewer->friends->user:d;
		RELATE user:e->friends->user:viewer;
		LET $term = "co";
		${suggestions}
	`)
		expect(results.at(-1)).toEqual(
			["Cody", "Coww", "Cobalt", "Coconut"].map(username => ({
				friend: true,
				status: "Offline",
				username,
			}))
		)
	}
)

test.skipIf(!surreal)(
	"suggestions fall back to one visible match, including the viewer, or none",
	() => {
		const results = runQueries(`
		${setup}
		CREATE user:later SET username = "Acorn";
		CREATE user:first SET username = "Cobalt";
		LET $term = "co";
		${suggestions}
		LET $term = "task";
		${suggestions}
		LET $term = "missing";
		${suggestions}
	`)
		expect(results.at(-7)).toEqual([
			{ friend: false, status: "Offline", username: "Cobalt" },
		])
		expect(results.at(-4)).toEqual([
			{ friend: false, status: "Online", username: "Taskmanager" },
		])
		expect(results.at(-1)).toEqual([])
	}
)

test.skipIf(!surreal)(
	"indexed suggestions match substrings in existing and newly created usernames",
	() => {
		const results = runQueries(`
		${setup}
		CREATE user:other SET username = "Demo_A1";
		LET $term = "km";
		${suggestions}
		LET $term = "_a";
		${suggestions}
		LET $term = "1";
		${suggestions}
	`)
		expect(results.at(-7)).toEqual([
			{ friend: false, status: "Online", username: "Taskmanager" },
		])
		const other = [
			{ friend: false, status: "Offline", username: "Demo_A1" },
		]
		expect(results.at(-4)).toEqual(other)
		expect(results.at(-1)).toEqual(other)
	}
)

test.skipIf(!surreal)(
	"Library searches include all Library types and keep Catalog results separate",
	() => {
		const search = /DEFINE FUNCTION OVERWRITE fn::search\(.+?\n\};/s.exec(
			init
		)?.[0]
		const results = runQueries(`
		${search}
		LET $query = "Demo";
		LET $packageItems = [9];
		FOR $id IN [3, 4, 5, 10, 13, 8] {
			CREATE type::record("asset", $id) SET type = $id, name = "Demo", visibility = "Visible", price = 0, forSale = true;
		};
		CREATE asset:9 SET name = "Demo", visibility = "Visible", type = 4, forSale = true;
		CREATE asset:11 SET name = "Demo", visibility = "Pending", type = 10, forSale = true;
		CREATE asset:12 SET name = "Demo", visibility = "Visible", type = 10, forSale = false, price = 25;
		CREATE asset:14 SET name = "Demo", visibility = "Visible", type = 8, forSale = false, price = 25;
		LET $library = true;
		LET $types = ${JSON.stringify(Object.values(libraryTabTypes))};
		${sql("assets")}
		LET $library = false;
		LET $types = ${JSON.stringify(Object.values(catalogTabTypes))};
		${sql("assets")}
	`)
		expect(results.at(-4)).toHaveLength(5)
		expect(results.at(-4)).toEqual(
			expect.arrayContaining(
				[3, 4, 5, 10, 13].map(id => ({
					forSale: true,
					id,
					name: "Demo",
					price: 0,
				}))
			)
		)
		expect(results.at(-1)).toHaveLength(2)
		expect(results.at(-1)).toEqual(
			expect.arrayContaining([
				{ forSale: true, id: 8, name: "Demo", price: 0 },
				{ forSale: false, id: 14, name: "Demo", price: 25 },
			])
		)
	}
)
