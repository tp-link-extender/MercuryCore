import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "./testDatabase.ts"

const sql = sqlIn(import.meta.dir)

test.skipIf(!surreal)(
	"active bans and terminations block offers and close trades even after an outage",
	() => {
		const results = runQueries(`
		CREATE user:alice SET username="Alice";
		CREATE user:bob SET username="Bob";
		CREATE user:cara SET username="Cara";
		LET $since = d'2030-01-01T00:00:00Z';
		LET $users = [user:alice, user:bob];
		RELATE user:mod->moderation->user:alice SET active=true, type="Ban", time=d'2029-12-31T00:00:00Z';
		RELATE user:mod->moderation->user:bob SET active=true, type="Termination", time=$since;
		RELATE user:mod->moderation->user:cara SET active=true, type="Ban", time=$since;
		LET $user = user:alice;
		${sql("tradeUser")}
		LET $user = user:bob;
		${sql("tradeUser")}
		${sql("tradeBans")}
	`)
		expect(results.at(-4)).toEqual([])
		expect(results.at(-2)).toEqual([])
		expect(results.at(-1)).toHaveLength(2)
		expect(results.at(-1)).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ active: true, userId: "alice" }),
				expect.objectContaining({ active: true, userId: "bob" }),
			])
		)
	}
)

test.skipIf(!surreal)(
	"warnings and old bans do not close offers made after reactivation",
	() => {
		const results = runQueries(`
		CREATE user:alice SET username="Alice";
		LET $user = user:alice;
		LET $users = [$user, user:bob];
		LET $since = d'2030-01-01T00:00:00Z';
		RELATE user:mod->moderation->user:alice SET active=false, type="Ban", time=d'2029-12-31T00:00:00Z';
		RELATE user:mod->moderation->user:bob SET active=true, type="Warning", time=$since;
		${sql("tradeUser")}
		${sql("tradeBans")}
		RELATE user:mod->moderation->user:alice SET active=false, type="Ban", time=$since;
		${sql("tradeBans")}
	`)
		expect(results.at(-4)).toEqual([{ id: "alice", username: "Alice" }])
		expect(results.at(-3)).toEqual([])
		expect(results.at(-1)).toMatchObject([
			{ active: false, userId: "alice" },
		])
	}
)
