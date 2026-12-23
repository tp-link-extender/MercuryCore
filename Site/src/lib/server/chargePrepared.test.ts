import { expect, test } from "bun:test"
import type { Outcome } from "economy/api"
import { chargePrepared } from "./chargePrepared"

async function run(
	charge: () => Promise<Outcome>,
	prepare = (): Promise<void> => Promise.resolve()
): Promise<{ result: unknown; steps: string[] }> {
	const steps: string[] = []
	const result = await chargePrepared(
		() => {
			steps.push("prepare")
			return prepare()
		},
		() => {
			steps.push("charge")
			return charge()
		},
		// oxlint-disable-next-line typescript/require-await -- chargePrepared expects a promise
		async () => {
			steps.push("discard")
		}
	).catch((error: unknown) => error)
	return { result, steps }
}

test("charges last, and keeps what was charged for or might have been", async () => {
	for (const outcome of ["done", "unknown"] as const)
		expect(await run(() => Promise.resolve(outcome))).toEqual({
			result: outcome,
			steps: ["prepare", "charge"],
		})

	const error = new Error("lost")
	expect(await run(() => Promise.reject(error))).toEqual({
		result: error,
		steps: ["prepare", "charge"],
	})
})

test("discards what was prepared after a definite refusal", async () => {
	expect(await run(() => Promise.resolve("rejected"))).toEqual({
		result: "rejected",
		steps: ["prepare", "charge", "discard"],
	})
})

test("never charges when preparation fails", async () => {
	const error = new Error("disk full")
	expect(
		await run(
			() => Promise.resolve("done"),
			() => Promise.reject(error)
		)
	).toEqual({ result: error, steps: ["prepare", "discard"] })
})
