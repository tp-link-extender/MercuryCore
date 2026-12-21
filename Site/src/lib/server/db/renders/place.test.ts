import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = (name: string) =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#.*$/gm,
		""
	)

test.skipIf(!surreal)(
	"only the active render can download its own place and publish a frame",
	() => {
		const init = sql("../../init")
		const results = runQueries(`
		${init.slice(init.indexOf("DEFINE TABLE OVERWRITE render "), init.indexOf("DEFINE TABLE OVERWRITE thumbnailCache "))}
		CREATE place:7 SET name = "Baseplate";
		LET $relativeId = 7;
		LET $renderType = "Place";
		LET $downloadTicket = "test-ticket";
		${sql("create")}
		LET $old = (SELECT VALUE id FROM render)[0];
		LET $render = $old;
		LET $placeId = 7;
		${sql("start")}
		${sql("download")}
		LET $placeId = 8;
		${sql("download")}
		${sql("create")}
		LET $render = $old;
		LET $placeId = 7;
		${sql("start")}
		${sql("complete")}
		${sql("download")}
		${sql("task")}
		${sql("queue")}
	`)
		expect(
			results.filter(
				row =>
					JSON.stringify(row) === '[{"downloadTicket":"test-ticket"}]'
			)
		).toHaveLength(1)
		expect(results.at(-3)).toEqual([])
		expect(results.at(-2)).toMatchObject([
			{ relativeId: 7, status: "Error" },
		])
		expect(results.at(-1)).toMatchObject([
			{ asset: { name: "Baseplate" }, status: "Pending" },
			{ asset: { name: "Baseplate" }, status: "Error" },
		])
	}
)
