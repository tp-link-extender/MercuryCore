import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)

test.skipIf(!surreal)(
	"profile games are newest first and exclude deleted, unowned and private visitor results",
	() => {
		const results = runQueries(`
			CREATE place:123456789 SET created = d"2026-02-01T00:00:00Z", clientVersion = 2016, deleted = false, privateServer = false;
			CREATE place:223456789 SET created = d"2026-01-01T00:00:00Z", clientVersion = 2013, deleted = false, privateServer = false;
			CREATE place:323456789 SET created = d"2026-03-01T00:00:00Z", clientVersion = 2013, deleted = false, privateServer = true;
			CREATE place:423456789 SET deleted = true, privateServer = false;
			CREATE place:523456789 SET deleted = false, privateServer = false;
			LET $ids = [place:223456789, place:423456789, place:123456789, place:323456789];
			LET $isOwnProfile = true;
			${sql("owned")}
			LET $isOwnProfile = false;
			${sql("owned")}
		`)
		const latest = expect.objectContaining({
			clientVersion: 2016,
			id: 123456789,
		})
		const older = expect.objectContaining({
			clientVersion: 2013,
			id: 223456789,
		})
		expect(results.at(-3)).toEqual([
			expect.objectContaining({ id: 323456789, privateServer: true }),
			latest,
			older,
		])
		expect(results.at(-1)).toEqual([latest, older])
	}
)
