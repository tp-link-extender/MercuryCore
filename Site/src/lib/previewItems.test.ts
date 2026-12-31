import { expect, test } from "bun:test"
import { oneEquippable } from "./character.ts"
import { previewItems } from "./previewItems.ts"

const hats = [1, 2, 3].map(id => ({ id, type: 8 }))
const shirt = { id: 4, type: 11 }
const tool = { id: 5, type: 19 }
const bow = { id: 6, type: 8 }
const worn = [...hats, shirt, tool]

test("trying on a fourth hat drops only the oldest hat and does not mutate the outfit", () => {
	const result = previewItems(worn, [bow], false)
	expect(result).toEqual([bow, tool, shirt, hats[2], hats[1]])
	expect(worn).toEqual([...hats, shirt, tool])
})

test("an already equipped item is included only once", () => {
	const result = previewItems(worn, [{ ...hats[0] }], false)
	expect(result.map(item => item.id).sort()).toEqual([1, 2, 3, 4, 5])
})

test("hiding accessories keeps preview items and clothing", () => {
	expect(previewItems(worn, [bow], true)).toEqual([bow, shirt])
	expect(previewItems(worn, [tool], true)).toEqual([tool, shirt])
	expect(previewItems(worn, [shirt], true)).toEqual([shirt])
})

test("previewed gear and package parts replace the matching slots", () => {
	for (const type of [...oneEquippable, 19]) {
		const item = { id: 12, type }
		expect(previewItems([{ id: 11, type }], [item, bow], false)).toEqual([
			item,
			bow,
		])
	}
})

test("library and non-wearable assets cannot enter the preview", () => {
	expect(
		previewItems(
			worn,
			[3, 4, 5, 10, 13, 32].map(type => ({ id: type + 20, type })),
			false
		)
	).toHaveLength(worn.length)
})
