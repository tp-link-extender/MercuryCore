import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = readFileSync(join(import.meta.dir, "library.surql"), "utf8")

test.skipIf(!surreal)(
	"Studio pages eligible models by name and ID and clamps missing pages",
	() => {
		const query = readFileSync(
			join(import.meta.dir, "selectionPage.surql"),
			"utf8"
		)
		const results = runQueries(`
		CREATE asset:1 SET name="A", type=10, visibility="Moderated";
		CREATE asset:2 SET name="B", type=10, visibility="Visible";
		CREATE asset:3 SET name="B", type=10, visibility="Pending";
		CREATE asset:4 SET name="A", type=10, visibility="Visible";
		CREATE asset:5 SET name="A", type=5, visibility="Visible";
		CREATE asset:6 SET name="A", type=10, visibility="Visible";
		LET $ids = [asset:3, asset:1, asset:5, asset:2, asset:4, asset:7];
		LET $limit = 2;
		LET $requested = 1;
		${query}
		LET $requested = 99;
		${query}
		LET $ids = [asset:1, asset:5];
		${query}
	`)
		expect(results.at(-5)).toMatchObject({
			models: [{ id: 4 }, { id: 2 }],
			page: 1,
			pages: 2,
		})
		expect(results.at(-3)).toMatchObject({
			models: [{ id: 3, visibility: "Pending" }],
			page: 2,
			pages: 2,
		})
		expect(results.at(-1)).toEqual({ models: [], page: 1, pages: 1 })
	}
)

test.skipIf(!surreal)(
	"counts and pages only the specified owned asset type, regardless of visibility or sale status",
	() => {
		const results = runQueries(`
		CREATE asset:1 SET name="Pending", type=5, visibility="Pending", forSale=false, price=0, created=d'2020-01-01T00:00:00Z';
		CREATE asset:2 SET name="Moderated", type=5, visibility="Moderated", forSale=false, price=0, created=d'2020-01-02T00:00:00Z';
		CREATE asset:3 SET name="Visible", type=5, visibility="Visible", forSale=true, price=5, created=d'2020-01-02T00:00:00Z', fileVersion="version";
		CREATE asset:4 SET name="Other type", type=4, created=d'2020-01-03T00:00:00Z';
		CREATE asset:5 SET name="Other owner", type=5, created=d'2020-01-04T00:00:00Z';
		LET $ids = [asset:1, asset:2, asset:3, asset:4, asset:6];
		LET $type = 5;
		LET $limit = 2;
		LET $offset = 0;
		${sql}
		LET $offset = 2;
		${sql}
	`)
		expect(results.at(-5)).toBe(3)
		expect(results.at(-4)).toMatchObject([
			{
				fileVersion: "version",
				forSale: true,
				id: 3,
				name: "Visible",
				price: 5,
			},
			{ forSale: false, id: 2, name: "Moderated", price: 0 },
		])
		expect(results.at(-2)).toBe(3)
		expect(results.at(-1)).toMatchObject([
			{ forSale: false, id: 1, name: "Pending", price: 0 },
		])
	}
)
