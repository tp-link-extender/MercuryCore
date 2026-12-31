import { expect, test } from "bun:test"
import { runQueries, sqlIn, surreal } from "./db/testDatabase.ts"
import {
	studioInsertGrant,
	studioInsertSession,
	studioProofSlot,
} from "./studioInsertion.ts"

const key = "test-insertion-key-2013"
const session =
	"1164bdbba9252a882911b5ac71d5404f678294434c820a785d0b61c331297c37"
const grant = `${session}.0e036261e3cfec69e173bb90a2aff6321f10497bd31114b6a9198e1e64857fa6`
const proof = `${session}.1800000000.eab6314b84a37bb14be6f1e4735f2dbb7840b1bfd267680bfbe440e53c07cc78`
const now = 1800000000000

test("Studio 2013 proofs match Mariner and only authorise the requested asset for a short time", () => {
	expect(studioInsertGrant("test-studio-session", key)).toBe(grant)
	expect(studioInsertGrant("test-studio-session", "password")).toBeUndefined()
	expect(studioProofSlot.length).toBe(proof.length)
	expect(studioInsertSession(123456789, proof, key, now)).toBe(session)
	expect(studioInsertSession(123456780, proof, key, now)).toBeUndefined()
	for (const time of [now - 61000, now + 61000])
		expect(studioInsertSession(123456789, proof, key, time)).toBeUndefined()
	for (const invalid of [
		grant,
		studioProofSlot,
		proof.slice(0, -1),
		`${proof.slice(0, -1)}1`,
	])
		expect(
			studioInsertSession(123456789, invalid, key, now)
		).toBeUndefined()
})

test.skipIf(!surreal)(
	"only a live, unmoderated Studio session can identify the asset owner",
	() => {
		const query = sqlIn(import.meta.dir)("db/sessions/insertUser")
		const results = runQueries(`
		CREATE user:owner;
		LET $sess = session:test;
		CREATE $sess SET expires = time::now() + 1h;
		RELATE user:owner->hasSession->session:test;
		${query}
		RELATE user:staff->moderation->user:owner SET active = true;
		${query}
		UPDATE moderation SET active = false;
		UPDATE $sess SET expires = time::now() - 1h;
		${query}
		DELETE $sess;
		${query}
	`)
		expect(results.at(-8)).toEqual(["owner"])
		expect(results.at(-6)).toEqual([])
		expect(results.at(-3)).toEqual([])
		expect(results.at(-1)).toEqual([])
	}
)
