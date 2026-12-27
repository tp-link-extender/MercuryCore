import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

test.skipIf(!surreal)(
	"inventory returns owned items in the selected tab without prices",
	() => {
		const query = sqlIn(import.meta.dir)("unlimitedAssets")
		const results = runQueries(`
		CREATE asset:1 SET type = 2, name = "Scroll", price = 5;
		CREATE asset:2 SET type = 8, name = "Hat", price = 15;
		CREATE asset:3 SET type = 2, name = "Other", price = 10;
		LET $type = 2;
		LET $ids = [asset:1, asset:2];
		LET $own = true;
		${query}
	`)
		expect(results.at(-1)).toEqual([
			{ fileVersion: null, id: 1, name: "Scroll" },
		])
	}
)

test.skipIf(!surreal)(
	"profile inventory only shows visible items owned by the viewed user in the selected category",
	() => {
		const query = sqlIn(import.meta.dir)("unlimitedAssets")
		const results = runQueries(`
		CREATE asset:1 SET type = 18, name = "Grin", visibility = "Visible", price = 10;
		CREATE asset:2 SET type = 18, name = "Pending", visibility = "Pending";
		CREATE asset:3 SET type = 18, name = "Removed", visibility = "Moderated";
		CREATE asset:4 SET type = 8, name = "Hat", visibility = "Visible";
		CREATE asset:5 SET type = 18, name = "Unowned", visibility = "Visible";
		LET $type = 18;
		LET $ids = [asset:1, asset:2, asset:3, asset:4];
		LET $own = false;
		${query}
	`)
		expect(results.at(-1)).toEqual([
			{ fileVersion: null, id: 1, name: "Grin" },
		])
	}
)

test.skipIf(!surreal)(
	"Library inventory tabs select the correct items and thumbnail versions",
	() => {
		const query = sqlIn(import.meta.dir)("unlimitedAssets")
		const results = runQueries(`
		CREATE asset:1 SET type = 10, name = "Model", fileVersion = "v1", visibility = "Visible";
		CREATE asset:2 SET type = 4, name = "Mesh", fileVersion = "v2", visibility = "Visible";
		CREATE asset:3 SET type = 3, name = "Audio", visibility = "Visible";
		CREATE asset:4 SET type = 5, name = "Script", visibility = "Visible";
		LET $ids = [asset:1, asset:2, asset:3, asset:4];
		LET $own = false;
		LET $type = 10; ${query}
		LET $type = 4; ${query}
		LET $type = 3; ${query}
		LET $type = 5; ${query}
	`)
		expect(results.at(-7)).toEqual([
			{ fileVersion: "v1", id: 1, name: "Model" },
		])
		expect(results.at(-5)).toEqual([
			{ fileVersion: "v2", id: 2, name: "Mesh" },
		])
		expect(results.at(-3)).toEqual([
			{ fileVersion: null, id: 3, name: "Audio" },
		])
		expect(results.at(-1)).toEqual([
			{ fileVersion: null, id: 4, name: "Script" },
		])
	}
)
