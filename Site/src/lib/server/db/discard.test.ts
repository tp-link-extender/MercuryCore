import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "./testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#.*$/gm,
		""
	)

test.skipIf(!surreal)(
	"discarding an uncharged creation leaves other records alone",
	() => {
		const results = runQueries(`
		CREATE user:a, user:b, group:one, group:two;
		RELATE user:a->member->group:one;
		RELATE user:b->member->group:two;
		LET $group = group:one;
		${sql("groups/discard")}

		CREATE asset:1, asset:2, asset:3, asset:4;
		RELATE asset:1->imageAsset->asset:2;
		RELATE asset:3->imageAsset->asset:4;
		LET $asset = asset:1;
		LET $imageAsset = asset:2;
		${sql("catalog/discard")}

		RETURN {
			assets: (SELECT VALUE record::id(id) FROM asset),
			groups: (SELECT VALUE record::id(id) FROM group),
			images: (SELECT VALUE record::id(in) FROM imageAsset),
			members: (SELECT VALUE record::id(in) FROM member),
		};
	`)
		expect(results.at(-1)).toEqual({
			assets: [3, 4],
			groups: ["two"],
			images: [3],
			members: ["b"],
		})
	}
)
