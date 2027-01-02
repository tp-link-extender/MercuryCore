import { expect, test } from "bun:test"
import { headshotUrl, refreshHeadshots } from "./headshots.ts"

test("published renders update matching headshots across username casing", () => {
	expect(headshotUrl("Tester")).toBe("/api/avatar/Tester")
	refreshHeadshots("tester", "first")
	expect(headshotUrl("Tester")).toBe("/api/avatar/Tester?r=first")
	refreshHeadshots("Tester", "second")
	expect(headshotUrl("tester")).toBe("/api/avatar/tester?r=second")
	expect(headshotUrl("Other")).toBe("/api/avatar/Other")
})
