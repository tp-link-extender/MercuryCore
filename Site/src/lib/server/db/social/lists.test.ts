import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal, userVisibility } from "../testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8")

test.skipIf(!surreal)(
	"both follow lists reach the 501st distinct user in username order",
	() => {
		const results = runQueries(`
		${userVisibility}
		CREATE user:me;
		LET $id = user:me;
		LET $includeModerated = false;
		LET $pageSize = 50;
		FOR $i IN 0..501 {
			LET $other = type::record("user", <string>$i);
			CREATE $other SET username = <string>(1500 - $i);
			RELATE $id->follows->$other;
			RELATE $other->follows->$id;
		};
		LET $duplicate = type::record("user", "0");
		RELATE $id->follows->$duplicate;
		LET $offset = 500;
		${sql("following")}
		${sql("followers")}
	`)
		expect(results.slice(-4)).toMatchObject([
			[{ username: "1500" }],
			501,
			[{ username: "1500" }],
			501,
		])
	}
)

test.skipIf(!surreal)(
	"request pages and badges count each incoming sender once",
	() => {
		const results = runQueries(`
		${userVisibility}
		CREATE user:me;
		CREATE user:a SET username="Alice";
		CREATE user:b SET username="Bob";
		CREATE user:c SET username="Chris";
		LET $user = user:me;
		LET $includeModerated = false;
		LET $pageSize = 1;
		LET $offset = 1;
		RELATE user:me->request->user:c;
		RELATE user:b->request->user:me;
		RELATE user:a->request->user:me;
		RELATE user:a->request->user:me;
		${sql("requests")}
		${sql("requestCount")}
	`)
		expect(results.slice(-2)).toMatchObject([[{ username: "Bob" }], 2])
	}
)
