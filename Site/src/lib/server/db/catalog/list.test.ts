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
	LET $closedIds=[];
	LET $resalePrices={};
	LET $sort="lowest";
	LET $limit=1;
	LET $offset=0;
`

test.skipIf(!surreal)(
	"Resale prices govern availability, sorting, and price filters",
	() => {
		const results = runQueries(`${setup}
		LET $resalePrices={"1":25,"3":12};
		LET $limit=10;
		${list}
	`)
		expect(results.slice(-2)).toMatchObject([
			2,
			[
				{ id: 3, price: 12 },
				{ id: 2, price: 20 },
			],
		])
	}
)

test.skipIf(!surreal)(
	"A free resale is available at a maximum price of 0",
	() => {
		const results = runQueries(`${setup}
		LET $from=0;
		LET $to=0;
		LET $resalePrices={"3":0};
		${list}
	`)
		expect(results.slice(-2)).toMatchObject([1, [{ id: 3, price: 0 }]])
	}
)

test.skipIf(!surreal)("Nine-digit price bounds are inclusive", () => {
	const results = runQueries(`${setup}
		UPDATE asset:1 SET price=999999999;
		LET $resalePrices={"3":999999999};
		LET $from=999999999;
		LET $to=999999999;
		LET $limit=10;
		${list}
	`)
	expect(results.slice(-2)).toMatchObject([
		2,
		[
			{ id: 1, price: 999999999 },
			{ id: 3, price: 999999999 },
		],
	])
})

test.skipIf(!surreal)("Closed Limiteds are excluded before pagination", () => {
	const results = runQueries(`${setup} LET $closedIds=[1]; ${list}`)
	expect(results.slice(-2)).toMatchObject([1, [{ id: 2 }]])
})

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
		LET $sort="highest";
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

test.skipIf(!surreal)(
	"Catalog and Library sort by creation date before paging, with stable ties",
	() => {
		const results = runQueries(`
			${setup}
			UPDATE asset:1 SET created=d'2026-01-02T00:00:00Z';
			UPDATE asset:2 SET created=d'2026-01-02T00:00:00Z';
			UPDATE asset:3 SET created=d'2026-01-01T00:00:00Z';
			LET $offsale=true;
			LET $sort="recent";
			LET $limit=2;
			${list}
			LET $offset=2;
			${list}
		`)
		expect(results.slice(-7)).toMatchObject([
			null,
			3,
			[{ id: 1 }, { id: 2 }],
			null,
			null,
			3,
			[{ id: 3 }],
		])
	}
)
