import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/^\s*#.*$/gm,
		""
	)
const init = sql("../../init")
const search = /DEFINE FUNCTION OVERWRITE fn::search\(.+?\n\};/s.exec(init)?.[0]
const currentContent =
	/DEFINE FUNCTION OVERWRITE fn::currentContent\(.+?\n\};/s.exec(init)?.[0]
const clampPages = /DEFINE FUNCTION OVERWRITE fn::clampPages\(.+?\n\};/s.exec(
	init
)?.[0]

for (const { active, permissionLevel, visible } of [
	{ active: true, permissionLevel: 1, visible: false },
	{ active: true, permissionLevel: 2, visible: false },
	{ active: true, permissionLevel: 3, visible: true },
	{ active: true, permissionLevel: 4, visible: true },
	{ active: true, permissionLevel: 5, visible: true },
	{ active: false, permissionLevel: 1, visible: true },
	{ active: false, permissionLevel: 5, visible: true },
])
	test.skipIf(!surreal)(
		`profile visibility with active moderation ${active} and permission level ${permissionLevel}`,
		() => {
			const results = runQueries(`
				${search}
				${currentContent}
				CREATE user:viewer SET username="Viewer", permissionLevel=${permissionLevel};
				CREATE user:target SET username="Moderated", usernameLower="moderated", description=[], status="Offline";
				RELATE user:viewer->moderation->user:target SET active=${active}, note="Rule violation", type="Ban", time=d'2029-12-31T00:00:00Z', timeEnds=d'2030-01-01T00:00:00Z';
				RELATE user:viewer->friends->user:target;
				LET $user = user:viewer;
				LET $id = $user;
				LET $includeModerated = ${permissionLevel >= 3};
				LET $username = "MODERATED";
				LET $query = "moderated";
				LET $search = $query;
				LET $pageSize = 50;
				LET $offset = 0;
				${sql("../search/users")}
				${sql("../social/userPage")}
				${sql("../social/findUser")}
				${sql("../social/friends")}
				${sql("../accounts/adminUsers")}
			`)
			const user = { status: "Offline", username: "Moderated" }
			const userWithModeration = { ...user, moderated: active }
			expect(results.slice(-6, -1)).toMatchObject(
				visible
					? [
							[userWithModeration],
							[{ id: "target", ...userWithModeration }],
							[{ id: "target" }],
							[userWithModeration],
							1,
						]
					: [[], [], [], [], 0]
			)
			if (active && permissionLevel >= 3) {
				expect(results.at(-5)).toMatchObject([
					{
						moderation: {
							moderator: "Viewer",
							note: "Rule violation",
							type: "Ban",
						},
					},
				])
				expect(results.at(-5)).toHaveProperty(
					"0.moderation.timeEnds",
					expect.stringContaining("2030-01-01")
				)
			} else if (visible)
				expect(results.at(-5)).toMatchObject([{ moderation: null }])
			expect(results.at(-1)).toEqual(
				expect.arrayContaining([
					expect.objectContaining(userWithModeration),
					expect.objectContaining({
						moderated: false,
						username: "Viewer",
					}),
				])
			)
		}
	)

for (const permissionLevel of [2, 3]) {
	const includeModerated = permissionLevel >= 3
	const alice = { moderated: true, username: "Alice" }
	const bob = { moderated: false, username: "Bob" }
	const visible = includeModerated ? [alice, bob] : [bob]
	const setup = `
		${currentContent}
		CREATE user:viewer SET username="Viewer", usernameLower="viewer", permissionLevel=${permissionLevel}, description=[];
		CREATE user:a SET username="Alice";
		CREATE user:b SET username="Bob";
		RELATE user:viewer->moderation->user:a SET active=true;
		RELATE user:viewer->moderation->user:b SET active=false;
		LET $user = user:viewer;
		LET $id = $user;
		LET $includeModerated = ${includeModerated};
		RELATE user:a->friends->user:viewer;
		RELATE user:viewer->friends->user:b;
	`

	test.skipIf(!surreal)(
		`level ${permissionLevel} filters social lists before pagination and counts only visible users`,
		() => {
			const lists = [
				sql("../social/friends"),
				sql("../social/followers"),
				sql("../social/following"),
				sql("../social/requests"),
				sql("../social/requestCount"),
			].join("\n")
			const results = runQueries(`
				${setup}
				FOR $other IN [user:a, user:b] {
					RELATE $user->follows->$other;
					RELATE $other->follows->$user;
					RELATE $other->request->$user;
				};
				LET $search = "";
				LET $username = "viewer";
				LET $pageSize = 1;
				LET $offset = 0;
				${lists}
				LET $offset = 1;
				${lists}
				${sql("../social/userPage")}
			`)
			const count = visible.length
			const firstPage = results.slice(-18, -10)
			const secondPage = results.slice(-9, -1)
			for (const index of [0, 2, 4, 6]) {
				expect(firstPage[index]).toMatchObject(visible.slice(0, 1))
				expect(secondPage[index]).toMatchObject(visible.slice(1))
				expect(firstPage[index + 1]).toBe(count)
				expect(secondPage[index + 1]).toBe(count)
			}
			expect(results.at(-1)).toMatchObject([
				{
					followerCount: count,
					followingCount: count,
					friendCount: count,
				},
			])
		}
	)

	test.skipIf(!surreal)(
		`level ${permissionLevel} sees consistent Home friends, group members, and group totals`,
		() => {
			const results = runQueries(`
				${setup}
				${search}
				${clampPages}
				CREATE group:g SET name="Group";
				RELATE user:a->member->group:g;
				RELATE user:b->member->group:g;
				LET $group = group:g;
				LET $ids = [$group];
				LET $query = "Group";
				LET $page = 1;
				${sql("../feed/home")}
				${sql("../groups/members")}
				${sql("../groups/group")}
				${sql("../groups/owned")}
				${sql("../search/groups")}
				${sql("../groups/list")}
			`)
			const members = visible.map((user): unknown =>
				expect.objectContaining(user)
			)
			const group = { memberCount: visible.length }
			expect(results.at(-8)).toHaveLength(visible.length)
			expect(results.at(-8)).toEqual(expect.arrayContaining(members))
			expect(results.at(-6)).toHaveProperty(
				"0.members.length",
				visible.length
			)
			expect(results.at(-6)).toHaveProperty(
				"0.members",
				expect.arrayContaining(members)
			)
			for (const rows of results.slice(-6, -1))
				expect(rows).toMatchObject([group])
		}
	)
}
