import { expect, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { notificationListQuery } from "./listQuery.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8")
const list = sql("list")

test("sorting requires explicit query placeholders", () => {
	expect(() =>
		notificationListQuery("SELECT * FROM notification", false, true)
	).toThrow()
	for (const oldest of [true, false]) {
		const query = notificationListQuery(list, false, oldest)
		expect(query).toContain(
			oldest ? "created ASC, id ASC" : "created DESC, id DESC"
		)
	}
})

const surreal = process.env.SURREAL_BIN || Bun.which("surreal")

// The SQL shell saves history in its working directory.
function runQueries(query: string): unknown[] {
	if (!surreal) throw new Error("Set SURREAL_BIN to the SurrealDB executable")
	const cwd = mkdtempSync(join(tmpdir(), "notification-test-"))
	try {
		const result = Bun.spawnSync({
			cmd: [
				surreal,
				"sql",
				"-e",
				"memory",
				"--ns",
				"test",
				"--db",
				"test",
				"--json",
			],
			cwd,
			stdin: Buffer.from(`${query.replaceAll(/\s+/g, " ")}\n`),
		})
		const output = result.stdout.toString()
		const rows = /\[.*\]/.exec(output)?.[0]
		if (!rows) throw new Error(output || result.stderr.toString())
		const parsed: unknown = JSON.parse(rows)
		if (!Array.isArray(parsed)) throw new TypeError(output)
		return parsed
	} finally {
		rmSync(cwd, { force: true, recursive: true })
	}
}

const schema = /DEFINE TABLE OVERWRITE notification.+?(?=DEFINE TABLE)/s.exec(
	sql("../../init")
)?.[0]
const setup = `
	${schema}
	CREATE user:a SET username = "Alice";
	CREATE user:b SET username = "Bob";
	LET $user = user:b;
	RELATE user:a->notification:a->user:b SET read=false, created=d'2025-01-01T00:00:00Z', type="Follower", note="A", relativeId="a";
	RELATE user:a->notification:b->user:b SET read=false, created=d'2025-01-01T00:00:00Z', type="Follower", note="B", relativeId="b";
	RELATE user:b->notification:c->user:a SET read=false, type="Follower", note="C", relativeId="c";
`

test.skipIf(!surreal)(
	"pagination and unread summaries stay accurate beyond 100 rows",
	() => {
		const results = runQueries(`
		${setup}
		FOR $i IN 0..101 {
			RELATE user:a->notification->user:b SET read=true, created=d'2026-01-01T00:00:00Z', type="Follower", note="Read", relativeId="r";
		};
		LET $pageSize = 1;
		LET $offset = 0;
		${sql("count")}
		${sql("unreadCount")}
		${notificationListQuery(list, true, false)}
		${notificationListQuery(list, false, true)}
		LET $offset = 1;
		${notificationListQuery(list, false, true)}
	`)
		expect(results.slice(-6)).toMatchObject([
			103,
			2,
			[{ id: "b", sender: { username: "Alice" } }],
			[{ id: "a" }],
			null,
			[{ id: "b" }],
		])
	}
)

test.skipIf(!surreal)(
	"read actions ignore deleted and foreign records and update only the recipient",
	() => {
		const results = runQueries(`
		${setup}
		LET $notification = notification:missing;
		${sql("read")}
		LET $notification = notification:c;
		${sql("read")}
		LET $notification = notification:a;
		${sql("read")}
		${sql("unreadCount")}
		LET $notifications = [notification:b, notification:c, notification:missing];
		${sql("readSelected")}
		${sql("unreadCount")}
		UPDATE notification:b SET read=false;
		${sql("readAll")}
		${sql("unreadCount")}
		RETURN notification:c.read;
		${sql("count")}
	`)
		expect(results.slice(-15)).toMatchObject([
			null,
			[],
			null,
			[],
			null,
			[{ sender: { username: "Alice" }, type: "Follower" }],
			1,
			null,
			[{ note: "B" }],
			0,
			[{}],
			[{ note: "B" }],
			0,
			false,
			2,
		])
	}
)
