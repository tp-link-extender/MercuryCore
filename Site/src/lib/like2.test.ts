import { describe, expect, spyOn, test } from "bun:test"
import { likeFns, likePercentage, type Scored, vote } from "./like2.ts"

const scored = (overrides?: Partial<Scored>): Scored => ({
	dislikeCount: 0,
	dislikes: false,
	likeCount: 0,
	likes: false,
	score: 0,
	...overrides,
})

describe("likeFns", () => {
	test("liking twice only counts once", () => {
		const t = scored()
		likeFns.like(t)
		likeFns.like(t)
		expect(t.likes).toBe(true)
		expect(t.likeCount).toBe(1)
		expect(t.score).toBe(1)
	})

	test("disliking twice only counts once", () => {
		const t = scored()
		likeFns.dislike(t)
		likeFns.dislike(t)
		expect(t.dislikes).toBe(true)
		expect(t.dislikeCount).toBe(1)
		expect(t.score).toBe(-1)
	})

	test("switching dislike to like nets +2", () => {
		const t = scored({ dislikeCount: 1, dislikes: true, score: -1 })
		likeFns.like(t)
		expect(t.dislikes).toBe(false)
		expect(t.likes).toBe(true)
		expect(t.dislikeCount).toBe(0)
		expect(t.likeCount).toBe(1)
		expect(t.score).toBe(1)
	})

	test("unlike without a like is a no-op", () => {
		const t = scored()
		likeFns.unlike(t)
		expect(t.score).toBe(0)
	})
})

describe("vote", () => {
	const run = async (submit: () => Promise<boolean>): Promise<number[]> => {
		const saved = scored({ score: 5 })
		const shown: number[] = []
		await vote(
			saved,
			"like",
			(t = saved) => {
				shown.push(t.score)
			},
			submit
		)
		expect(saved).toEqual(scored({ score: 5 }))
		return shown
	}

	test("is shown before it is saved, and kept", async () => {
		expect(await run(() => Promise.resolve(true))).toEqual([6])
	})

	test("is undone when it is refused or fails", async () => {
		const log = spyOn(console, "error").mockImplementation(() => {})
		try {
			expect(await run(() => Promise.resolve(false))).toEqual([6, 5])
			expect(
				await run(() => Promise.reject(new Error("offline")))
			).toEqual([6, 5])
		} finally {
			log.mockRestore()
		}
	})
})

describe("likePercentage", () => {
	test("is NaN with no votes", () => {
		expect(Number.isNaN(likePercentage(0, 0))).toBe(true)
	})

	test("computes the share of likes", () => {
		expect(likePercentage(1, 0)).toBe(100)
		expect(likePercentage(0, 1)).toBe(0)
		expect(likePercentage(3, 1)).toBe(75)
		expect(likePercentage(1, 3)).toBe(25)
	})
})
