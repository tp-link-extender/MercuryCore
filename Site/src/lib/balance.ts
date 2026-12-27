import { formatNumber } from "#lib/i18n.ts"
import { getLocale } from "#lib/paraglide/runtime.js"

export const balanceDependency = "app:balance"
export const balanceRetryMs = 30000

export const formatBalance = (
	amount: bigint | number | undefined,
	grouped = true
): string =>
	amount === undefined ? "—" : formatNumber(amount, { useGrouping: grouped })

const digits = Object.freeze({ minimumIntegerDigits: 2, useGrouping: false })
const padded = new Map<string, string>()

function pad(value: number): string {
	const locale = getLocale()
	if (value >= 60) return formatNumber(value, digits, locale)
	const key = `${locale}-${value}`
	const cached = padded.get(key)
	if (cached !== undefined) return cached
	const result = formatNumber(value, digits, locale)
	padded.set(key, result)
	return result
}

interface Duration {
	days: string
	hours: string
	minutes: string
	seconds: string
}

export function stipendParts(due: number, now: number): Duration {
	const seconds = Math.max(0, Math.ceil((due - now) / 1000))
	return {
		days: pad(Math.floor(seconds / 86400)),
		hours: pad(Math.floor(seconds / 3600) % 24),
		minutes: pad(Math.floor(seconds / 60) % 60),
		seconds: pad(seconds % 60),
	}
}

export class BalanceRefresh {
	#refreshing = false
	#retryAt = 0
	readonly #refresh: () => Promise<void>

	constructor(refresh: () => Promise<void>) {
		this.#refresh = refresh
	}

	async check(
		now: number,
		amount: bigint | undefined,
		due: number | undefined
	): Promise<void> {
		if (this.#refreshing || now < this.#retryAt) return
		if (due === undefined ? amount !== undefined : now < due) return
		this.#refreshing = true
		this.#retryAt = now + balanceRetryMs
		try {
			await this.#refresh()
		} finally {
			this.#refreshing = false
		}
	}
}
