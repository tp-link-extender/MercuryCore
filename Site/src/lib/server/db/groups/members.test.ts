import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal, userVisibility } from "../testDatabase.ts"

const membersQuery = readFileSync(
	join(import.meta.dir, "members.surql"),
	"utf8"
)

test.skipIf(!surreal)(
	"at most 500 members are listed, with all of them counted",
	() => {
		const results = runQueries(`
		${userVisibility}
		CREATE group:big SET name = "Big";
		FOR $i IN 0..501 {
			LET $member = type::record("user", <string>$i);
			CREATE $member SET username = <string>$i;
			RELATE $member->member->group:big;
		};
		LET $group = group:big;
		LET $includeModerated = false;
		SELECT memberCount, array::len(members) AS listed FROM (${membersQuery.trim().replace(/;$/, "")});
	`)
		expect(results.at(-1)).toEqual([{ listed: 500, memberCount: 501 }])
	}
)
