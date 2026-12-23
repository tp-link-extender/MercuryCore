import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8")
const list = sql("list")
const search = /DEFINE FUNCTION OVERWRITE fn::search\(.+?\n\};/s.exec(
	sql("../../init")
)?.[0]

const setup = `
	${search}
	CREATE asset:1 SET name="Purple", price=10, forSale=true, visibility="Visible", type=8;
	CREATE asset:2 SET name="Purple", price=20, forSale=true, visibility="Visible", type=8;
	CREATE asset:3 SET name="Purple", price=15, forSale=false, visibility="Visible", type=8;
	CREATE asset:4 SET name="Purple", price=15, forSale=true, visibility="Visible", type=17;
	CREATE asset:5 SET name="Purple", price=15, forSale=true, visibility="Pending", type=8;
	CREATE asset:6 SET name="Purple", price=15, forSale=true, visibility="Visible", type=8;
	CREATE asset:7 SET name="Red", price=15, forSale=true, visibility="Visible", type=8;
	LET $type=8;
	LET $packageItems=[6];
	LET $search="PURPLE";
	LET $from=10;
	LET $to=20;
	LET $offsale=false;
	LET $limitedIds=NULL;
	LET $descending=false;
	LET $limit=1;
	LET $offset=0;
`

test.skipIf(!surreal)(
	"Catalog counts all matching items before pagination",
	() => {
		const results = runQueries(`
		${setup}
		${list}
		LET $offset=1;
		${list}
	`)
		expect(results.slice(-7)).toMatchObject([
			null,
			2,
			[{ id: 1 }],
			null,
			null,
			2,
			[{ id: 2 }],
		])
	}
)

test.skipIf(!surreal)(
	"Catalog combines sale status, limited sources, and price filters",
	() => {
		const results = runQueries(`
		${setup}
		LET $offsale=true;
		LET $limitedIds=[1,3];
		LET $descending=true;
		LET $limit=15;
		${list}
		LET $from=15;
		${list}
	`)
		expect(results.slice(-7)).toMatchObject([
			null,
			2,
			[{ id: 3 }, { id: 1 }],
			null,
			null,
			1,
			[{ id: 3 }],
		])
	}
)
