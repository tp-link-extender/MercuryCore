import { describe, expect, test } from "bun:test"
import { computeFloatingPosition } from "./floating"

const reference = {
	bottom: 108,
	height: 40,
	left: 100,
	right: 300,
	top: 68,
	width: 200,
}

describe("computeFloatingPosition", () => {
	test("places below the reference, matching its width, offset by 8px", () => {
		expect(
			computeFloatingPosition(
				reference,
				{ height: 120, width: 200 },
				{ height: 800, width: 1024 }
			)
		).toEqual({ placement: "bottom", x: 100, y: 116 })
	})

	test("flips above when below does not fit", () => {
		expect(
			computeFloatingPosition(
				{ ...reference, bottom: 700, top: 660 },
				{ height: 120, width: 200 },
				{ height: 800, width: 1024 }
			)
		).toEqual({ placement: "top", x: 100, y: 532 })
	})

	test("shifts back inside the viewport at the right edge", () => {
		expect(
			computeFloatingPosition(
				{ ...reference, left: 900, right: 1100 },
				{ height: 120, width: 200 },
				{ height: 800, width: 1024 }
			).x
		).toBe(824)
	})

	test("clamps within the viewport when neither side fits", () => {
		const position = computeFloatingPosition(
			reference,
			{ height: 1000, width: 200 },
			{ height: 800, width: 1024 }
		)
		expect(position.y).toBe(0)
		expect(position.placement).toBe("bottom")
	})

	test("honours a custom offset", () => {
		expect(
			computeFloatingPosition(
				reference,
				{ height: 120, width: 200 },
				{ height: 800, width: 1024 },
				0
			).y
		).toBe(108)
	})
})
