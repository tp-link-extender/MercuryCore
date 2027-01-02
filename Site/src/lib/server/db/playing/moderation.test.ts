import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const table = (name: string): number =>
	init.indexOf(`DEFINE TABLE OVERWRITE ${name} `)
const schema =
	init.slice(table("auditLog"), table("playerProfile")) +
	init.slice(table("moderation"), table("notification")) +
	init.slice(table("playing"), table("profileNote")) +
	init.slice(
		init.indexOf("DEFINE FUNCTION OVERWRITE fn::auditLog"),
		init.indexOf("DEFINE FUNCTION OVERWRITE fn::clampPages")
	) +
	/DEFINE FUNCTION OVERWRITE fn::placeFull\(.+?\n\};/s.exec(init)?.[0]

const setup = (year: number): string => `
	${schema}
	CREATE user:staff SET username = "Moderator", permissionLevel = 4;
	CREATE user:target SET username = "Target", permissionLevel = 1;
	CREATE user:other SET username = "Other", permissionLevel = 1;
	CREATE place:42 SET clientVersion = ${year}, storeLaunch = "launch", maxPlayers = 10;
	LET $year = ${year};
	LET $place = place:42;
	LET $launch = "launch";
	LET $user = user:target;
	LET $moderatee = $user;
	LET $connection = "connection";
	LET $clientPort = 12345;
	LET $reason = "Test restriction";
	LET $note = "Test audit entry";
`

const ticket = `
	LET $account = $user;
	LET $username = $user.username;
	${sql("start")}
	LET $playing = (SELECT VALUE id FROM $user->playing WHERE valid)[0];
`

const claim = `
	${ticket}
	${sql("claim")}
`

for (const year of [2013, 2016]) {
	const stages = ["claim", "joinConsume", "config", "lease"]
	for (const [index, stage] of stages.entries())
		test.skipIf(!surreal)(
			`${year} a ban before ${stage} invalidates the current join and rejects late requests`,
			() => {
				const results = runQueries(`
					${setup(year)}
					${ticket}
					${stages
						.slice(0, index)
						.map(name => sql(name))
						.join("\n")}
					RETURN {
						valid: $playing.valid,
						claimed: $playing.claimed IS NOT NONE,
						admitted: $playing.admitted IS NOT NONE,
						configured: $playing.configured IS NOT NONE,
						joined: $playing.joined IS NOT NONE
					};
					LET $user = user:staff;
					LET $moderationAction = "Ban";
					LET $timeEnds = time::now() + 1h;
					${sql("../moderation/moderate")}
					LET $user = $moderatee;
					${sql("claim")}
					RETURN "claim";
					${sql("joinConsume")}
					RETURN "admit";
					${sql("config")}
					RETURN "config";
					LET $confirm = false;
					${sql("lease")}
					RETURN "renew";
					LET $confirm = true;
					${sql("lease")}
					RETURN "confirm";
					${sql("start")}
					RETURN "restart";
					RETURN {
						connections: (SELECT VALUE connection FROM playRevocation),
						tickets: count(SELECT id FROM playing),
						visits: count(SELECT id FROM playHistory WHERE joined IS NOT NONE)
					};
				`)
				expect(results).toContainEqual({
					admitted: index >= 2,
					claimed: index >= 1,
					configured: index >= 3,
					joined: false,
					valid: index === 0,
				})
				const before = (label: string): unknown =>
					results[results.indexOf(label) - 2]
				expect(before("claim")).toBeNull()
				expect(before("admit")).toEqual([])
				expect(before("config")).toBeNull()
				expect(before("renew")).toEqual([])
				expect(before("confirm")).toEqual([])
				expect(before("restart")).toEqual([])
				expect(results.at(-1)).toEqual({
					connections: index === 0 ? [] : ["connection"],
					tickets: 0,
					visits: 0,
				})
			}
		)

	test.skipIf(!surreal)(
		`${year} moderation targets only the affected relay, invalidates spare codes, and requires a new launch after unban`,
		() => {
			const results = runQueries(`
				${setup(year)}
				${claim}
				${sql("joinConsume")}
				${sql("config")}
				LET $confirm = true;
				${sql("lease")}
				${sql("start")}
				LET $spare = $code;
				LET $user = user:other;
				LET $connection = "other";
				${claim}
				${sql("joinConsume")}
				${sql("config")}
				${sql("lease")}
				CREATE playRevocation:old SET placeId = 42, connection = "previous", launchHash = "old";
				LET $user = user:staff;
				LET $moderationAction = "Ban";
				LET $timeEnds = time::now() + 1h;
				${sql("../moderation/moderate")}
				RETURN "after ban";
				${sql("joinedUsers")}
				${sql("lease")}
				LET $user = $moderatee;
				${sql("../moderation/unmoderate")}
				${sql("start")}
				RETURN {
					blocked: count(SELECT id FROM $user->playing) = 0,
					archived: count(SELECT id FROM playHistory WHERE user = $user AND joined IS NOT NONE) = 1,
					queued: count(SELECT id FROM playRevocation),
					logged: count(SELECT id FROM auditLog)
				};
				LET $user = user:staff;
				${sql("../moderation/unban")}
				LET $code = $spare;
				${sql("claim")}
				RETURN "old code checked";
				LET $user = $moderatee;
				LET $connection = "new";
				${claim}
			`)
			const at = results.indexOf("after ban")
			const notices = results[at - 2]
			expect(notices).toMatchObject([
				{ connection: "connection", placeId: 42 },
			])
			expect(notices).toHaveProperty(
				"0.launchHash",
				expect.stringMatching(/^[a-f0-9]{64}$/)
			)
			expect(notices).toHaveProperty(
				"0.session",
				expect.stringMatching(/^[a-z0-9]{20}$/)
			)
			expect(results[at + 1]).toEqual([
				{ id: "other", permissionLevel: 1 },
			])
			expect(results[at + 3]).toHaveLength(1)
			expect(results).toContainEqual({
				archived: true,
				blocked: true,
				logged: 1,
				queued: 2,
			})
			expect(results[results.indexOf("old code checked") - 2]).toBeNull()
			expect(results.at(-2)).toMatchObject({ user: { id: "target" } })
		}
	)

	test.skipIf(!surreal)(
		`${year} a termination during loading cannot be undone by self-reactivation or a late confirmation`,
		() => {
			const results = runQueries(`
				${setup(year)}
				${claim}
				${sql("joinConsume")}
				${sql("config")}
				LET $user = user:staff;
				LET $moderationAction = "Termination";
				LET $timeEnds = time::now();
				${sql("../moderation/moderate")}
				LET $user = $moderatee;
				${sql("../moderation/unmoderate")}
				LET $confirm = true;
				${sql("lease")}
				RETURN "late confirm";
				${sql("start")}
				RETURN {
					actions: (SELECT VALUE type FROM moderation WHERE active),
					connections: (SELECT VALUE connection FROM playRevocation),
					visits: count(SELECT id FROM playHistory WHERE joined IS NOT NONE),
					tickets: count(SELECT id FROM playing)
				};
			`)
			expect(results[results.indexOf("late confirm") - 2]).toEqual([])
			expect(results.at(-1)).toEqual({
				actions: ["Termination"],
				connections: ["connection"],
				tickets: 0,
				visits: 0,
			})
		}
	)
}

for (const action of ["Ban", "Warning"])
	test.skipIf(!surreal)(
		`an ended ${action} still requires reactivation before another ticket can be issued`,
		() => {
			const results = runQueries(`
				${setup(2016)}
				LET $user = user:staff;
				LET $moderationAction = "${action}";
				LET $timeEnds = time::now() - 1m;
				${sql("../moderation/moderate")}
				RETURN "no live sessions";
				LET $user = $moderatee;
				${sql("start")}
				RETURN "before reactivation";
				${sql("../moderation/unmoderate")}
				${sql("start")}
			`)
			expect(results[results.indexOf("no live sessions") - 2]).toEqual([])
			expect(results[results.indexOf("before reactivation") - 2]).toEqual(
				[]
			)
			expect(results.at(-2)).toEqual([
				expect.stringMatching(/^[a-z0-9]{20}$/),
			])
		}
	)
