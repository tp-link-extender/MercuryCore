import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal, userVisibility } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const commentSchema = init.slice(
	init.indexOf("DEFINE TABLE OVERWRITE comment "),
	init.indexOf("DEFINE TABLE OVERWRITE group ")
)
const schema = `
	${userVisibility}
	${commentSchema}
	${init.slice(init.indexOf("DEFINE FUNCTION OVERWRITE fn::currentContent"), init.indexOf("DEFINE FUNCTION OVERWRITE fn::getComments"))}
	${init.slice(init.indexOf("DEFINE TABLE OVERWRITE playing "), init.indexOf("DEFINE TABLE OVERWRITE recentlyWorn "))}
	CREATE user:me SET username = "Me";
	CREATE user:friend SET username = "Friend";
	CREATE user:other SET username = "Other";
	CREATE user:following SET username = "Following";
	CREATE user:follower SET username = "Follower";
	RELATE user:me->friends->user:friend;
	RELATE user:other->friends->user:me;
	RELATE user:me->follows->user:following;
	RELATE user:follower->follows->user:me;
	LET $user = user:me;
	LET $includeModerated = false;
	LET $forum = true;
`

test.skipIf(!surreal)(
	"Only top-level statuses are indexed for existing and new comments across restarts",
	() => {
		const results = runQueries(`
			${commentSchema.slice(0, commentSchema.indexOf("DEFINE FIELD IF NOT EXISTS statusAuthor"))}
			CREATE user:me;
			CREATE comment:old SET type = ["status"];
			CREATE comment:asset SET type = ["asset", 1];
			RELATE user:me->createdComment->comment:old;
			RELATE user:me->createdComment->comment:asset;
			${commentSchema}
			SELECT VALUE out FROM createdComment WHERE statusAuthor = user:me;
			${commentSchema}
			CREATE comment:new SET type = ["status"];
			CREATE comment:reply SET type = ["status", "old"];
			RELATE user:me->createdComment->comment:new;
			RELATE user:me->createdComment->comment:reply;
			SELECT VALUE out FROM createdComment WHERE statusAuthor = user:me ORDER BY out;
		`)
		expect(results).toContainEqual(["comment:old"])
		expect(results.at(-1)).toEqual(["comment:new", "comment:old"])
	}
)

test.skipIf(!surreal)(
	"Activity includes the viewer, friends, followers, and people followed without duplicates",
	() => {
		const statuses = ["friend", "other", "following", "follower", "me"]
			.map(
				(name, index) => `
		CREATE comment:${name} SET type = ["status"], created = time::now() - ${index + 1}d;
		RELATE user:${name}->createdComment->comment:${name};
	`
			)
			.join("")
		const results = runQueries(`
		${schema}
		${statuses}
		RELATE user:me->follows->user:friend;
		RELATE user:friend->follows->user:me;
		CREATE comment:hidden SET type = ["status"], visibility = "Moderated";
		RELATE user:friend->createdComment->comment:hidden;
		CREATE comment:reply SET type = ["status", "friend"];
		RELATE user:friend->createdComment->comment:reply;
		RELATE comment:reply->commentLink->comment:friend;
		LET $oldest = false;
		LET $after = NONE;
		LET $limit = 11;
		${sql("activity")}
		LET $oldest = true;
		LET $after = comment:following;
		LET $limit = 1;
		${sql("activity")}
	`)
		expect(results.at(-5)).toMatchObject([
			{ id: "friend", replies: 1 },
			{ id: "other" },
			{ id: "following" },
			{ id: "follower" },
			{ id: "me" },
		])
		expect(results.at(-1)).toMatchObject([{ id: "other" }])
	}
)

test.skipIf(!surreal)(
	"Home excludes banned authors from Activity and forum previews until reactivation",
	() => {
		const results = runQueries(`
			${schema}
			LET $includeModerated = true;
			LET $oldest = false;
			LET $after = NONE;
			LET $limit = 11;
			CREATE forumCategory:games SET name = "Games", description = "Games";
			CREATE comment:topic SET type = ["forum", "games"];
			CREATE comment:status SET type = ["status"];
			RELATE user:friend->createdComment->comment:topic;
			RELATE user:friend->createdComment->comment:status;
			RELATE user:me->moderation->user:friend SET active = true, type = "Ban";
			${sql("home")}
			${sql("activity")}
			UPDATE moderation SET active = false;
			${sql("home")}
			${sql("activity")}
		`)
		expect(results.slice(-7, -5)).toEqual([[], []])
		expect(results.slice(-2)).toMatchObject([
			[{ id: "topic" }],
			[{ id: "status" }],
		])
	}
)

test.skipIf(!surreal)(
	"A newly posted status appears first in the author's activity",
	() => {
		const results = runQueries(`
		${schema}
		CREATE comment:previous SET type = ["status"], created = time::now() - 1h;
		RELATE user:friend->createdComment->comment:previous;
		LET $type = ["status"];
		LET $content = "My new status";
		LET $comment = NONE;
		${sql("../comments/create")}
		LET $oldest = false;
		LET $after = NONE;
		LET $limit = 11;
		${sql("activity")}
	`)
		expect(results.at(-1)).toMatchObject([
			{ author: { username: "Me" }, currentContent: "My new status" },
			{ id: "previous" },
		])
	}
)

test.skipIf(!surreal)(
	"Home combines joined sessions, excludes private games and lists public forum threads",
	() => {
		const results = runQueries(`
		${schema}
		CREATE place:1 SET name = "First", deleted = false, privateServer = false;
		CREATE place:2 SET name = "Second", deleted = false, privateServer = false;
		CREATE place:3 SET deleted = false, privateServer = true;
		CREATE place:4 SET deleted = true, privateServer = false;
		CREATE place:5 SET deleted = false, privateServer = false;
		CREATE playHistory SET created = time::now(), ping = time::now(), replaced = false, user = $user, place = place:1, joined = time::now() - 2d;
		CREATE playHistory SET created = time::now(), ping = time::now(), replaced = false, user = $user, place = place:2, joined = time::now() - 1d;
		CREATE playHistory SET created = time::now(), ping = time::now(), replaced = false, user = $user, place = place:3, joined = time::now();
		CREATE playHistory SET created = time::now(), ping = time::now(), replaced = false, user = $user, place = place:4, joined = time::now();
		CREATE playHistory SET created = time::now(), ping = time::now(), replaced = false, user = user:other, place = place:5, joined = time::now();
		RELATE user:me->playing->place:1 SET joined = time::now();
		RELATE user:me->playing->place:5;
		CREATE forumCategory:games SET name = "Games", description = "Games";
		CREATE comment:post SET type = ["forum","games"], content = [{text:"Hello"}];
		RELATE user:other->createdComment->comment:post;
		CREATE comment:hidden SET type = ["forum","games"], visibility = "Deleted";
		CREATE comment:reply SET type = ["forum","games","post"];
		RELATE comment:reply->commentLink->comment:post;
		${sql("home")}
	`)
		expect(results.at(-3)).toMatchObject([
			{ id: 1, name: "First" },
			{ id: 2, name: "Second" },
		])
		expect(results.at(-2)).toMatchObject({ friendCount: 2 })
		expect(results.at(-1)).toMatchObject([
			{
				category: "Games",
				currentContent: "Hello",
				id: "post",
				replies: 1,
			},
		])
	}
)

test.skipIf(!surreal)(
	"Home has no public feed or game fallback for a new account",
	() => {
		const results = runQueries(`
		${schema}
		CREATE user:new;
		CREATE place:1 SET name = "Public", privateServer = false, deleted = false;
		CREATE comment:unrelated SET type = ["status"];
		RELATE user:friend->createdComment->comment:unrelated;
		LET $user = user:new;
		LET $oldest = false;
		LET $after = NONE;
		LET $limit = 11;
		LET $forum = false;
		${sql("home")}
		${sql("activity")}
	`)
		expect(results.slice(-4)).toEqual([
			[],
			{ friendCount: 0, friends: [] },
			[],
			[],
		])
	}
)

test.skipIf(!surreal)(
	"Activity pages stay stable when new posts arrive and timestamps match",
	() => {
		const results = runQueries(`
		${schema}
		LET $oldest = false;
		LET $after = NONE;
		LET $limit = 11;
		LET $time = time::now() - 1h;
		${Array.from(
			{ length: 12 },
			(_, i) => `
			CREATE comment:p${i + 10} SET type = ["status"], created = $time;
			RELATE user:friend->createdComment->comment:p${i + 10};
		`
		).join("")}
		${sql("activity")}
		CREATE comment:latest SET type = ["status"];
		RELATE user:other->createdComment->comment:latest;
		LET $after = comment:p12;
		${sql("activity")}
	`)
		expect(results.at(-5)).toHaveLength(11)
		expect(results.at(-1)).toMatchObject([{ id: "p11" }, { id: "p10" }])
	}
)

test.skipIf(!surreal)(
	"Home caps each row at 10 while retaining the total number of friends",
	() => {
		const rows = Array.from(
			{ length: 12 },
			(_, i) => `
		CREATE user:u${i} SET username = "Person${i}";
		RELATE user:me->friends->user:u${i};
		CREATE place:${i + 1} SET name = "Game ${i}", deleted = false, privateServer = false;
		CREATE playHistory SET created = time::now(), ping = time::now(), replaced = false,
			user = $user, place = place:${i + 1}, joined = time::now() - ${i + 1}d;
	`
		).join("")
		const results = runQueries(`
		${schema}
		${rows}
		LET $forum = false;
		${sql("home")}
	`)
		expect(results.at(-3)).toMatchObject(
			Array.from({ length: 10 }, (_, i) => ({ id: i + 1 }))
		)
		expect(results.at(-2)).toEqual({
			friendCount: 14,
			friends: Array.from({ length: 10 }, () => expect.any(Object)),
		})
	}
)
