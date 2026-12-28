import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal, userVisibility } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const audit = /DEFINE FUNCTION OVERWRITE fn::auditLog\(.+?\n\};/s.exec(
	init
)?.[0]

for (const [version, approve, expected, pending] of [
	["new", true, "new", false],
	["new", false, "old", false],
	["stale", true, "old", true],
	["stale", false, "old", true],
] as const)
	test.skipIf(!surreal)(
		`review profile banner ${version} with approval ${approve}`,
		() => {
			const results = runQueries(`
			${userVisibility}
			${audit}
			DEFINE TABLE auditLog;
			CREATE user:owner SET username = "Owner", pendingBanner = "new", profileBanner = "old", bannerSubmitted = time::now();
			LET $user = user:owner;
			LET $version = "${version}";
			LET $reviewer = user:staff;
			LET $note = "Banner";
			LET $approve = ${approve};
			LET $offset = 0;
			LET $limit = 24;
			${sql("reviewProfile")}
			${sql("pendingProfiles")}
			SELECT VALUE profileBanner FROM ONLY user:owner;
			count(SELECT * FROM auditLog);
		`)
			expect(results.slice(-4)).toEqual([
				pending ? 1 : 0,
				pending
					? [{ id: "owner", uploader: "Owner", version: "new" }]
					: [],
				expected,
				pending ? 0 : 1,
			])
		}
	)

test.skipIf(!surreal)(
	"only public places can replace a banner, and making one private hides the link",
	() => {
		const current =
			/DEFINE FUNCTION OVERWRITE fn::currentContent\(.+?\n\};/s.exec(
				init
			)?.[0]
		const profile = sql("../social/userPage")
		const results = runQueries(`
		${userVisibility}
		${current}
		DEFINE TABLE moderation;
		CREATE user:owner SET username="Owner", usernameLower="owner", description=[], profileLayout="original", profileBanner="old", pendingBanner="new";
		CREATE place:123456789 SET name="Test", deleted=false, privateServer=true;
		LET $user = user:owner;
		LET $username = "Owner";
		LET $includeModerated = false;
		LET $place = place:123456789;
		LET $layout = "reordered";
		${sql("selectProfile")}
		${profile}
		UPDATE $place SET privateServer=false;
		${sql("selectProfile")}
		${profile}
		UPDATE $place SET privateServer=true;
		${profile}
		UPDATE $place SET privateServer=false, deleted=true;
		${profile}
	`)
		expect(results.at(-8)).toMatchObject([
			{
				bannerPending: true,
				profileBanner: "old",
				profileLayout: "original",
			},
		])
		expect(results.at(-5)).toMatchObject([
			{
				bannerPending: false,
				bannerPlace: { id: 123456789, name: "Test" },
				profileLayout: "reordered",
			},
		])
		for (const index of [-3, -1])
			expect(results.at(index)).toMatchObject([{ bannerPlace: null }])
	}
)

test.skipIf(!surreal)(
	"restoring the default saves the layout and clears both banner versions",
	() => {
		const results = runQueries(`
		CREATE user:owner SET profileLayout="old", profileBanner="approved", pendingBanner="pending", bannerSubmitted=time::now();
		LET $user = user:owner;
		LET $layout = "saved";
		LET $place = NONE;
		${sql("selectProfile")}
		SELECT * FROM ONLY user:owner;
	`)
		expect(results.at(-2)).toMatchObject([
			{ pendingBanner: "pending", profileBanner: "approved" },
		])
		expect(results.at(-1)).toEqual({
			id: "user:owner",
			profileLayout: "saved",
		})
	}
)
