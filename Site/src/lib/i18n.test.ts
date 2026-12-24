import { describe, expect, test } from "bun:test"
import { formatRelative } from "./i18n.ts"

const now = Date.UTC(2026, 11, 24, 12)
const ago = (ms: number): string => formatRelative(now - ms, now, "en")

describe("formatRelative", () => {
	test("is just now under a minute either way", () => {
		expect(ago(0)).toBe("just now")
		expect(ago(59e3)).toBe("just now")
		expect(ago(-59e3)).toBe("just now")
	})

	test("uses the largest whole unit", () => {
		expect(ago(60e3)).toBe("1 minute ago")
		expect(ago(3599e3)).toBe("59 minutes ago")
		expect(ago(3600e3)).toBe("1 hour ago")
		expect(ago(86400e3)).toBe("1 day ago")
		expect(ago(29 * 86400e3)).toBe("29 days ago")
		expect(ago(30 * 86400e3)).toBe("1 month ago")
		expect(ago(364 * 86400e3)).toBe("12 months ago")
		expect(ago(365 * 86400e3)).toBe("1 year ago")
	})

	test("describes times in the future", () => {
		expect(ago(-3 * 86400e3)).toBe("in 3 days")
	})
})
