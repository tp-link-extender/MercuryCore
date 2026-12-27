import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal, userVisibility } from "../testDatabase.ts"
import { notificationListQuery } from "./listQuery.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/^\s*#[^\n]*/gm,
		""
	)
const list = sql("list")

test("sorting requires explicit query placeholders", () => {
	expect(() =>
		notificationListQuery("SELECT * FROM notification", "all", true)
	).toThrow()
	for (const oldest of [true, false]) {
		const query = notificationListQuery(list, "all", oldest)
		expect(query).toContain(
			oldest ? "created ASC, id ASC" : "created DESC, id DESC"
		)
	}
})

const init = sql("../../init")
const schema = init
	.match(
		/DEFINE TABLE OVERWRITE (?:notification|request|friends|follows) .+?(?=DEFINE TABLE|BEGIN TRANSACTION)/gs
	)
	?.join("\n")
const notify = /DEFINE FUNCTION OVERWRITE fn::notify\(.+?\n\};/s.exec(init)?.[0]
const setup = `
	${userVisibility}
	${schema}
	CREATE user:a SET username = "Alice";
	CREATE user:b SET username = "Bob";
	LET $user = user:b;
	RELATE user:a->notification:a->user:b SET read=false, created=d'2025-01-01T00:00:00Z', type="Follower", note="A", relativeId="a";
	RELATE user:a->notification:b->user:b SET read=false, created=d'2025-01-01T00:00:00Z', type="Follower", note="B", relativeId="b";
	RELATE user:b->notification:c->user:a SET read=false, type="Follower", note="C", relativeId="c";
`

test.skipIf(!surreal)(
	"Banned senders are hidden from notifications and totals",
	() => {
		const results = runQueries(`
		${setup}
		RELATE user:b->moderation->user:a SET active=true, type="Ban";
		LET $pageSize = 10;
		LET $offset = 0;
		${sql("count")}
		${sql("unreadCount")}
		${notificationListQuery(list, "all", false)}
	`)
		expect(results.slice(-3)).toEqual([[], 0, []])
	}
)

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
		${notificationListQuery(list, "unread", false)}
		${notificationListQuery(list, "all", true)}
		LET $offset = 1;
		${notificationListQuery(list, "all", true)}
	`)
		expect(results.slice(-6)).toMatchObject([
			[{ count: 103, type: "Follower" }],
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
			[{ count: 2, type: "Follower" }],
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
	${userVisibility}
	${schema}
	${notify}
	CREATE user:a, user:b;
	LET $user = user:a;
	LET $user2 = user:b;
	LET $relativeId = "a";
`

const reversePair = "LET $user = user:b; LET $user2 = user:a;"

for (const type of [
	"TradeReceived",
	"TradeAccepted",
	"TradeDeclined",
	"TradeCountered",
])
	test.skipIf(!surreal)(
		`${type} is unread only for the recipient and retains its trade link when opened`,
		() => {
			const results = runQueries(`
			${socialSetup}
			UPDATE user:a SET username="Alice";
			LET $sender = user:a;
			LET $receiver = user:b;
			LET $type = "${type}";
			LET $detail = NONE;
			LET $relativeId = "abcdefghijklmnopqrst";
			${sql("notify")}
			${sql("unreadCount")}
			LET $user = user:b;
			${sql("unreadCount")}
			LET $notification = (SELECT VALUE id FROM notification)[0];
			${sql("read")}
			${sql("unreadCount")}
		`)
			expect(results.slice(-6)).toMatchObject([
				0,
				null,
				1,
				null,
				[
					{
						relativeId: "abcdefghijklmnopqrst",
						sender: { username: "Alice" },
						type,
					},
				],
				0,
			])
		}
	)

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
				[null, "History"],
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
					{ note: null, read: true },
					{ note: "History", read: false },
				],
				[],
			])
		}
	)

test.skipIf(!surreal)(
	"accepting one of two crossed requests answers both",
	() => {
		const results = runQueries(`
		${socialSetup}
		${sql("../social/request")}
		${reversePair}
		${sql("../social/request")}
		${sql("../social/acceptExisting")}
		SELECT * FROM request;
		SELECT VALUE read FROM notification WHERE type="FriendRequest";
		count(SELECT 1 FROM friends);
	`)
		expect(results.slice(-3)).toEqual([[], [true, true], 1])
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
		${sql("../social/request")}
		${sql("../social/cancel")}
		SELECT note, read FROM notification;
		SELECT * FROM request;
	`)
		expect(results.slice(-2)).toEqual([[{ note: null, read: false }], []])
	}
)

const backfill = init.match(/UPDATE notification SET .+?;/gs)?.join("\n")

test.skipIf(!surreal)(
	"older notifications gain their detail once and keep their sentence",
	() => {
		const legacy = [
			[
				"AsssetComment",
				String.raw`Al commented on your asset: a: b\nc`,
				"a: b\nc",
			],
			["AssetComment", "Al commented on your asset: hi", "hi"],
			[
				"CommentReply",
				"Al replied to your comment: x replied to your comment: y",
				"x replied to your comment: y",
			],
			["AssetCommentReply", "Al replied to your comment: hi", "hi"],
			["ForumPostReply", "Al replied to your post: hi", "hi"],
			["ForumReplyReply", "Al replied to your reply: hi", "hi"],
			["ItemPurchase", "Al just purchased your item: Hat", "Hat"],
			[
				"ItemPurchase",
				"Al just purchased your item Hat: Red",
				"Hat: Red",
			],
		]
		const results = runQueries(`
		${schema}
		CREATE user:a, user:b;
		${legacy
			.map(
				([type, note], i) =>
					`RELATE user:a->notification:n${i}->user:b SET read=false, type="${type}", note="${note}", relativeId="r";`
			)
			.join("\n")}
		${backfill}
		${backfill}
		SELECT id, type, detail, note != NONE AS kept FROM notification ORDER BY id;
	`)
		expect(results.at(-1)).toMatchObject(
			legacy.map(([type, , detail]) => ({
				detail,
				kept: true,
				type: type === "AsssetComment" ? "AssetComment" : type,
			}))
		)
	}
)

test.skipIf(!surreal)(
	"the list reports whether a quoted comment is still visible",
	() => {
		const comments =
			/DEFINE TABLE OVERWRITE comment SCHEMAFULL.+?(?=DEFINE TABLE)/s.exec(
				init
			)?.[0]
		const results = runQueries(`
		${userVisibility}
		${schema}
		${comments}
		CREATE user:a, user:b;
		CREATE comment:shown SET type=["status"], visibility="Visible";
		CREATE comment:gone SET type=["status"], visibility="Deleted";
		CREATE comment:removed SET type=["status"], visibility="Moderated";
		${["shown", "gone", "removed", "missing"]
			.map(
				(id, i) =>
					`RELATE user:a->notification:n${i}->user:b SET read=false, type="CommentReply", detail="hi", relativeId="${id}";`
			)
			.join("\n")}
		LET $user = user:b;
		LET $pageSize = 10;
		LET $offset = 0;
		${notificationListQuery(list, "all", true)}
	`)
		expect(results.at(-1)).toMatchObject([
			{ commentVisibility: "Visible" },
			{ commentVisibility: "Deleted" },
			{ commentVisibility: "Moderated" },
			{ id: "n3" },
		])
	}
)

test.skipIf(!surreal)("the list can be filtered to one type", () => {
	const results = runQueries(`
		${setup}
		RELATE user:a->notification:d->user:b SET read=true, type="FriendRequest", note="D", relativeId="d";
		LET $pageSize = 10;
		LET $offset = 0;
		${notificationListQuery(list, "requests", false)}
		${notificationListQuery(list, "followers", false)}
	`)
	expect(results.slice(-2)).toMatchObject([
		[{ id: "d" }],
		[{ id: "b" }, { id: "a" }],
	])
})
