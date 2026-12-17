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

const init = sql("../../init")
const schema = init
	.match(
		/DEFINE TABLE OVERWRITE (?:notification|request|friends|follows) .+?(?=DEFINE TABLE)/gs
	)
	?.join("\n")
const notify = /DEFINE FUNCTION OVERWRITE fn::notify\(.+?\n\};/s.exec(init)?.[0]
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
		LET $read = true;
		LET $notifications = [notification:a, notification:b, notification:c, notification:missing];
		${sql("readSelected")}
		${sql("unreadCount")}
		UPDATE notification:b SET read=false;
		${sql("readAll")}
		${sql("unreadCount")}
		RETURN notification:c.read;
		${sql("count")}
	`)
		expect(results.slice(-16)).toMatchObject([
			null,
			[],
			null,
			[],
			null,
			[{ sender: { username: "Alice" }, type: "Follower" }],
			1,
			null,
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

test.skipIf(!surreal)(
	"marking unread is idempotent and scoped to the recipient",
	() => {
		const results = runQueries(`
		${setup}
		UPDATE [notification:a, notification:c] SET read=true;
		LET $read = false;
		LET $notifications = [notification:a, notification:b, notification:c, notification:missing];
		${sql("readSelected")}
		${sql("readSelected")}
		${sql("unreadCount")}
		RETURN notification:c.read;
	`)
		expect(results.slice(-4)).toMatchObject([
			[{ note: "A", read: false }],
			[],
			2,
			true,
		])
	}
)

const socialSetup = `
	${schema}
	${notify}
	CREATE user:a, user:b;
	LET $user = user:a;
	LET $user2 = user:b;
	LET $note = "Current";
	LET $relativeId = "a";
`

const reversePair = "LET $user = user:b; LET $user2 = user:a;"

for (const [create, remove, type] of [
	["request", "cancel", "FriendRequest"],
	["follow", "unfollow", "Follower"],
	["request", "unfriend", "NewFriend"],
])
	test.skipIf(!surreal)(
		`${remove} preserves manually reopened history`,
		() => {
			const friendship = remove === "unfriend"
			const results = runQueries(`
			${socialSetup}
			${sql(`../social/${create}`)}
			${friendship ? `${reversePair} ${sql("../social/acceptExisting")}` : ""}
			RELATE $user->notification:old->$user2 SET read=false, type="${type}", note="History", relativeId="a";
			LET $before = (SELECT VALUE note FROM notification WHERE type = "${type}" ORDER BY note);
			${sql(`../social/${remove}`)}
			RETURN $before;
			SELECT note, read FROM notification WHERE type = "${type}";
		`)
			expect(results.slice(-2)).toEqual([
				["Current", "History"],
				[{ note: "History", read: false }],
			])
		}
	)

for (const action of ["acceptExisting", "decline"])
	test.skipIf(!surreal)(
		`${action} marks only the current request as read`,
		() => {
			const results = runQueries(`
			${socialSetup}
			RELATE $user->notification:old->$user2 SET read=false, type="FriendRequest", note="History", relativeId="a";
			${sql("../social/request")}
			${reversePair}
			${sql(`../social/${action}`)}
			SELECT note, read FROM notification WHERE type="FriendRequest" ORDER BY note;
			SELECT * FROM request;
		`)
			expect(results.slice(-2)).toEqual([
				[
					{ note: "Current", read: true },
					{ note: "History", read: false },
				],
				[],
			])
		}
	)

test.skipIf(!surreal)(
	"legacy requests can be declined without guessing their notification",
	() => {
		const results = runQueries(`
		${socialSetup}
		RELATE $user2->request->$user;
		RELATE $user2->notification:old->$user SET read=false, type="FriendRequest", note="History", relativeId="b";
		${sql("../social/decline")}
		SELECT * FROM request;
		RETURN notification:old.read;
	`)
		expect(results.slice(-2)).toEqual([[], false])
	}
)

test.skipIf(!surreal)(
	"cancelling a second request preserves the reopened first request",
	() => {
		const results = runQueries(`
		${socialSetup}
		${sql("../social/request")}
		${reversePair}
		${sql("../social/decline")}
		LET $notifications = (SELECT VALUE id FROM notification WHERE read = true);
		LET $read = false;
		${sql("readSelected")}
		LET $user = user:a;
		LET $user2 = user:b;
		LET $note = "Second";
		${sql("../social/request")}
		${sql("../social/cancel")}
		SELECT note, read FROM notification;
		SELECT * FROM request;
	`)
		expect(results.slice(-2)).toEqual([
			[{ note: "Current", read: false }],
			[],
		])
	}
)
