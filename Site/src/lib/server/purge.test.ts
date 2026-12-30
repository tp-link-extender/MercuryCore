import { expect, test } from "bun:test"
import { purgePlace } from "./purge.ts"

const owner = { isOwner: true, place: { name: "Game" }, placeId: 42 }

function scenario(overrides: Partial<Parameters<typeof purgePlace>[2]> = {}) {
	const calls: string[] = []
	const record = <T>(step: string, value: T): Promise<T> => {
		calls.push(step)
		return Promise.resolve(value)
	}
	const actions: Parameters<typeof purgePlace>[2] = {
		drain: () => record("drain", { ok: true }),
		list: () =>
			record("verify", {
				ok: true,
				value: [
					[42, { status: 0 }],
					[43, { status: 2 }],
				],
			}),
		release: token => record(`release ${token}`, undefined),
		remove: token => record(`delete ${token}`, true),
		reserve: () => record("reserve", "lease"),
		stillOwns: () => record("ownership", true),
		...overrides,
	}
	return { actions, calls }
}

test("staff access and incorrect confirmation cannot even shut down a game", async () => {
	const { actions, calls } = scenario()
	const staff = { ...owner, isOwner: false, permissionLevel: 5 }
	expect(await purgePlace(staff, "Game", actions)).toBe("forbidden")
	expect(await purgePlace(owner, "game", actions)).toBe("mismatch")
	expect(calls).toEqual([])
})

test("purge requires confirmed shutdown and renewed ownership before deletion", async () => {
	const { actions, calls } = scenario()
	expect(await purgePlace(owner, "Game", actions)).toBe("success")
	expect(calls).toEqual([
		"reserve",
		"drain",
		"verify",
		"ownership",
		"delete lease",
	])
})

test("shutdown failure, missing status and any starting or running instance prevent deletion", async () => {
	for (const overrides of [
		{ drain: () => Promise.resolve({ ok: false }) },
		{ list: () => Promise.resolve({ ok: false as const }) },
		...[{}, { status: 1 }, { status: 2 }].map(server => ({
			list: () =>
				Promise.resolve({
					ok: true as const,
					value: [
						[42, { status: 0 }],
						[42, server],
					] as [number, { status?: number }][],
				}),
		})),
	]) {
		const { actions, calls } = scenario(overrides)
		expect(await purgePlace(owner, "Game", actions)).toBe("shutdown")
		expect(calls).not.toContain("delete lease")
		expect(calls.at(-1)).toBe("release lease")
	}
})

test("ownership changes and exceptions release the reservation", async () => {
	const lost = scenario({ stillOwns: () => Promise.resolve(false) })
	expect(await purgePlace(owner, "Game", lost.actions)).toBe("forbidden")
	expect(lost.calls).toEqual(["reserve", "drain", "verify", "release lease"])
	const failure = scenario({
		list: () => Promise.reject(new Error("offline")),
	})
	await expect(purgePlace(owner, "Game", failure.actions)).rejects.toThrow(
		"offline"
	)
	expect(failure.calls.at(-1)).toBe("release lease")
})
