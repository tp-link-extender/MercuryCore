import { expect, mock, test } from "bun:test"
import {
	BalanceRefresh,
	balanceRetryMs,
	formatBalance,
	stipendParts,
} from "./balance.ts"

test("balances distinguish zero from missing data and preserve uint64 precision", () => {
	expect(formatBalance(undefined)).toBe("—")
	expect(formatBalance(0n)).toBe("0")
	expect(formatBalance(18446744073709551615n)).toBe(
		"18,446,744,073,709,551,615"
	)
	expect(formatBalance(18446744073709551615n, false)).toBe(
		"18446744073709551615"
	)
})

test("countdown rounds up to the next second and stops at zero", () => {
	const countdown = (ms: number): string =>
		Object.values(stipendParts(1000 + ms, 1000)).join(":")
	expect(countdown(90061000)).toBe("01:01:01:01")
	expect(countdown(86399999)).toBe("01:00:00:00")
	expect(countdown(3600000)).toBe("00:01:00:00")
	expect(countdown(60000)).toBe("00:00:01:00")
	expect(countdown(1)).toBe("00:00:00:01")
	expect(countdown(0)).toBe("00:00:00:00")
	expect(countdown(-1)).toBe("00:00:00:00")
})

test("a valid legacy balance needs no polling and a future stipend waits until due", async () => {
	const refresh = mock(async () => {})
	const balance = new BalanceRefresh(refresh)
	await balance.check(0, 0n, undefined)
	await balance.check(99, 0n, 100)
	expect(refresh).not.toHaveBeenCalled()
	await balance.check(100, 0n, 100)
	await balance.check(101, 0n, 100)
	await balance.check(100 + balanceRetryMs, 20n, 43200100)
	expect(refresh).toHaveBeenCalledTimes(1)
})

test("unavailable balances retry after a failed refresh without overlapping requests", async () => {
	const pending = Promise.withResolvers<void>()
	const refresh = mock(() => pending.promise)
	const balance = new BalanceRefresh(refresh)
	const first = balance.check(0, undefined, undefined)
	await balance.check(balanceRetryMs, undefined, undefined)
	expect(refresh).toHaveBeenCalledTimes(1)
	pending.reject(new Error("offline"))
	expect(await first.catch((error: unknown) => error)).toEqual(
		new Error("offline")
	)
	refresh.mockResolvedValue(undefined)
	await balance.check(balanceRetryMs + 1, undefined, undefined)
	expect(refresh).toHaveBeenCalledTimes(2)
})
