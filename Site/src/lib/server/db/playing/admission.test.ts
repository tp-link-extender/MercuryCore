import { expect, test } from "bun:test"
import { RecordId, Surreal } from "surrealdb"
import { retryOnConflict } from "../retry.ts"
import { sqlIn, surreal } from "../testDatabase.ts"

const sql = sqlIn(import.meta.dir)
const init = sql("../../init")
const first = init.indexOf("DEFINE TABLE OVERWRITE playing ")
const full = init.indexOf("DEFINE FUNCTION OVERWRITE fn::placeFull")
const schema =
	init.slice(
		first,
		init.indexOf("DEFINE TABLE OVERWRITE recentlyWorn ", first)
	) +
	init.slice(full, init.indexOf("\n};", full) + 3) +
	init.slice(
		init.indexOf("DEFINE TABLE OVERWRITE auditLog"),
		init.indexOf("DEFINE TABLE OVERWRITE dataStoreEntry")
	) +
	init.slice(
		init.indexOf("DEFINE TABLE OVERWRITE moderation "),
		init.indexOf("DEFINE TABLE OVERWRITE notification ")
	) +
	init.slice(
		init.indexOf("DEFINE FUNCTION OVERWRITE fn::auditLog"),
		init.indexOf("DEFINE FUNCTION OVERWRITE fn::clampPages")
	)

async function tx(
	db: Surreal,
	name: string,
	args: { [_: string]: unknown }
): Promise<unknown> {
	const query = sql(name)
	const result = await retryOnConflict(() => db.query(query, args), query)
	return result.at(-2)
}

const withWorkers =
	(
		check: (workers: [Surreal, Surreal]) => Promise<void>
	): (() => Promise<void>) =>
	async (): Promise<void> => {
		if (!surreal) return
		const local = Bun.serve({
			fetch: () => new Response(),
			hostname: "127.0.0.1",
			port: 0,
		})
		const address = `127.0.0.1:${local.port}`
		await local.stop(true)
		const password = crypto.randomUUID()
		const process = Bun.spawn({
			cmd: [surreal, "db", "start", "--bind", address, "memory"],
			env: {
				PATH: Bun.env.PATH,
				SURREAL_PASS: password,
				SURREAL_USER: "fixture",
				SystemRoot: Bun.env.SystemRoot,
				TEMP: Bun.env.TEMP,
			},
			stderr: "ignore",
			stdout: "ignore",
			windowsHide: true,
		})
		const workers: [Surreal, Surreal] = [new Surreal(), new Surreal()]
		try {
			for (let i = 0; i < 100; i++) {
				if (process.exitCode !== null)
					throw new Error("Fixture database did not start")
				if (
					await fetch(`http://${address}/health`)
						.then(r => r.ok)
						.catch(() => false)
				)
					break
				await Bun.sleep(100)
			}
			for (const db of workers)
				await db.connect(`ws://${address}`, {
					authentication: { password, username: "fixture" },
					database: "test",
					namespace: "test",
				})
			const [db] = workers
			await db.query("DEFINE NAMESPACE test; DEFINE DATABASE test;")
			await db.query(schema)
			await check(workers)
		} finally {
			await Promise.allSettled(workers.map(db => db.close()))
			process.kill()
			await process.exited
		}
	}

test.skipIf(!surreal)(
	"independent workers grant 1 owner, 1 configuration, and 1 profile lease per launch",
	withWorkers(async workers => {
		const [db, other] = workers
		for (const year of [2013, 2016]) {
			const launch = crypto.randomUUID().replaceAll("-", "")
			const place = new RecordId("place", year)
			const account = `test${year}`
			const user = new RecordId("user", account)
			const username = `Player${year}`
			await db.query(
				`
				CREATE $place SET clientVersion = $year, storeLaunch = $launch, maxPlayers = 1;
				CREATE $user SET username = $username, permissionLevel = 1;
			`,
				{ launch, place, user, username, year }
			)
			const codes = await tx(db, "start", {
				mobile: false,
				place,
				user,
			})
			const code: unknown = Array.isArray(codes) ? codes.at(0) : undefined
			if (typeof code !== "string")
				throw new Error("Expected a launch code")
			expect(code).toMatch(/^[a-z0-9]{20}$/)
			const contenders = workers.map(() =>
				crypto.randomUUID().replaceAll("-", "")
			)
			const claims = await Promise.all(
				workers.map((worker, i) =>
					tx(worker, "claim", {
						clientPort: 31000 + i,
						code,
						connection: contenders[i],
						mobile: false,
						year,
					})
				)
			)
			expect(claims.filter(Boolean)).toHaveLength(1)
			const owner = claims.findIndex(Boolean)
			const claim = claims[owner]
			if (
				!claim ||
				typeof claim !== "object" ||
				!("session" in claim) ||
				typeof claim.session !== "string"
			)
				throw new Error("Expected a claimed session")
			const { session } = claim
			expect(session).not.toBe(code)
			const playing = new RecordId("playing", session)
			const fields = {
				account: user,
				launch,
				place,
				playing,
				username,
				year,
			}
			const binding = {
				...fields,
				confirm: false,
				connection: contenders[owner],
			}
			const receipt = { ...binding, confirm: true }
			const wrongYear = year === 2013 ? 2016 : 2013
			for (const change of [
				{ account: new RecordId("user", "other") },
				{ launch: crypto.randomUUID().replaceAll("-", "") },
				{ place: new RecordId("place", wrongYear) },
				{ username: "Other" },
				{ year: wrongYear },
			])
				expect(
					await tx(other, "joinConsume", {
						...binding,
						...change,
					})
				).toHaveLength(0)
			expect(await tx(db, "config", { playing, year })).toBeFalsy()
			await db.query("UPDATE $place SET storeLaunch = 'new-launch'", {
				place,
			})
			expect(
				await tx(other, "joinConsume", {
					...binding,
					launch: "new-launch",
				})
			).toHaveLength(0)
			await db.query("UPDATE $place SET storeLaunch = $launch", {
				launch,
				place,
			})
			const results = await Promise.all(
				workers.map((worker, i) =>
					tx(worker, "joinConsume", {
						...fields,
						connection: contenders[i],
					})
				)
			)
			expect(results[owner]).toHaveLength(1)
			expect(results[1 - owner]).toHaveLength(0)
			const [before] = await db.query(
				"SELECT admitted, joined, connection FROM ONLY $playing",
				{ playing }
			)
			expect(await tx(other, "joinConsume", binding)).toHaveLength(1)
			const [after] = await db.query(
				"SELECT admitted, joined, connection FROM ONLY $playing",
				{ playing }
			)
			expect(after).toEqual(before)
			expect(await tx(db, "lease", binding)).toHaveLength(1)
			expect(await tx(db, "lease", receipt)).toHaveLength(0)
			expect(
				await tx(db, "config", { playing, year: wrongYear })
			).toBeFalsy()
			const configs = await Promise.all(
				workers.map(worker => tx(worker, "config", { playing, year }))
			)
			expect(configs.filter(Boolean)).toHaveLength(1)
			expect(configs.find(Boolean)).toMatchObject({
				clientPort: 31000 + owner,
				session,
				user: { id: account, username },
			})
			expect(await tx(db, "lease", binding)).toHaveLength(1)
			const profile = {
				account,
				id: year,
				launch,
				player: 1,
				sequence: 0,
				sessionHash: "fixture",
				ticket: session,
			}
			expect(await tx(db, "../dataStores/profile", profile)).toEqual({
				error: "Inactive profile",
			})
			expect(
				await tx(db, "lease", {
					...receipt,
					connection: contenders[1 - owner],
				})
			).toHaveLength(0)
			const [pendingPlayers] = await db.query(sql("joinedUsers"), {
				place,
			})
			expect(pendingPlayers).toEqual([])
			expect(await tx(db, "lease", receipt)).toHaveLength(1)
			const [joined] = await db.query(
				"SELECT VALUE joined FROM ONLY $playing",
				{ playing }
			)
			expect(joined).toBeTruthy()
			expect(await tx(other, "lease", receipt)).toHaveLength(1)
			expect(
				await db.query("SELECT VALUE joined FROM ONLY $playing", {
					playing,
				})
			).toEqual([joined])
			const [players] = await db.query(sql("joinedUsers"), { place })
			expect(players).toEqual([{ id: account, permissionLevel: 1 }])
			expect(await tx(db, "../dataStores/profile", profile)).toEqual({
				data: "<Table></Table>",
			})
			expect(await tx(other, "../dataStores/profile", profile)).toEqual({
				error: "Invalid join",
			})
			const [leases] = await db.query(
				"SELECT * FROM profileLease WHERE player = 1"
			)
			expect(leases).toHaveLength(year === 2013 ? 1 : 2)
			const otherConnection = {
				...binding,
				connection: contenders[1 - owner],
			}
			expect(await tx(db, "lease", otherConnection)).toHaveLength(0)
			await tx(db, "close", otherConnection)
			expect(await tx(other, "lease", binding)).toHaveLength(1)
			await tx(db, "close", binding)
			expect(await tx(other, "lease", receipt)).toHaveLength(0)
			expect(await tx(other, "lease", binding)).toHaveLength(0)
			const [notices] = await db.query(sql("revocations"))
			expect(notices).toContainEqual(
				expect.objectContaining({
					connection: binding.connection,
					placeId: year,
					session,
				})
			)
			expect(await tx(db, "../dataStores/profile", profile)).toEqual({
				error: "Inactive profile",
			})
			const notice = new RecordId("playRevocation", session)
			await db.query(sql("acknowledge"), {
				connection: otherConnection.connection,
				notice,
			})
			const [pending] = await db.query(sql("revocations"))
			expect(pending).toEqual(notices)
			await db.query(sql("acknowledge"), {
				connection: binding.connection,
				notice,
			})
			const [empty] = await db.query(sql("revocations"))
			expect(empty).toEqual([])
			expect(
				await tx(db, "../dataStores/profile", {
					...profile,
					sequence: 1,
					xml: "final",
				})
			).toEqual({ data: "" })
		}
	}),
	30000
)

test.skipIf(!surreal)(
	"a simultaneous ban and ticket request leave no reusable code after unban on either version",
	withWorkers(async ([db, other]) => {
		// Use the Site's strict account schema so the shared revision must be persisted.
		await db.query(
			init.slice(
				init.indexOf("DEFINE TABLE OVERWRITE user "),
				init.indexOf("DEFINE TABLE OVERWRITE used ")
			)
		)
		const staff = new RecordId("user", "moderator")
		const defaults = `
			bodyColours = { Head: 1, LeftArm: 1, LeftLeg: 1, RightArm: 1, RightLeg: 1, Torso: 1 },
			email = "", hashedPassword = "fixture"
		`
		await db.query(
			`CREATE $staff SET username = "Moderator", permissionLevel = 4, ${defaults};`,
			{ staff }
		)
		for (const year of [2013, 2016]) {
			const place = new RecordId("place", year)
			const user = new RecordId("user", `target${year}`)
			await db.query(
				`
				CREATE $place SET clientVersion = $year, storeLaunch = "launch", maxPlayers = 10;
				CREATE $user SET username = "Target${year}", permissionLevel = 1, ${defaults};
				`,
				{ place, user, year }
			)
			const start = { mobile: false, place, user }
			const action = {
				moderatee: user,
				note: "Test audit entry",
				user: staff,
			}
			for (let attempt = 0; attempt < 4; attempt++) {
				const [codes] = await Promise.all([
					tx(db, "start", start),
					tx(other, "../moderation/moderate", {
						...action,
						moderationAction: "Ban",
						reason: "Test restriction",
						timeEnds: new Date(Date.now() + 3_600_000),
					}),
				])
				expect(
					await db.query("SELECT id FROM $user->playing", { user })
				).toEqual([[]])
				await tx(other, "../moderation/unban", action)
				if (Array.isArray(codes) && codes.length > 0)
					expect(
						await tx(db, "claim", {
							clientPort: 31000,
							code: codes[0],
							connection: "old",
							year,
						})
					).toBeFalsy()
			}
			expect(await tx(db, "start", start)).toHaveLength(1)
		}
	}),
	30000
)
