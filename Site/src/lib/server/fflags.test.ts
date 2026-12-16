import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { editFlags, readFlags } from "./fflags"

let dir = ""
let path = ""

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "fflags-"))
	path = join(dir, "settings.json")
	await writeFile(
		path,
		'{\n\t"DFFlagExample": "True",\n\t"DFIntExample": 12\n}\n'
	)
})

afterEach(async () => {
	await rm(dir, { force: true, recursive: true })
})

describe("readFlags", () => {
	test("reads the flags in a settings file", async () => {
		expect(await readFlags(path)).toEqual({
			DFFlagExample: "True",
			DFIntExample: 12,
		})
	})
})

describe("editFlags", () => {
	test("saves the edited flags in the file's format", async () => {
		await editFlags(path, flags => {
			flags.FFlagNew = "False"
		})

		expect(await readFile(path, "utf8")).toBe(
			'{\n\t"DFFlagExample": "True",\n\t"DFIntExample": 12,\n\t"FFlagNew": "False"\n}\n'
		)
	})

	test("returns the result of the edit", async () => {
		const removed = await editFlags(path, flags => {
			const had = Object.hasOwn(flags, "DFFlagExample")
			Reflect.deleteProperty(flags, "DFFlagExample")
			return had
		})

		expect(removed).toBe(true)
		expect(await readFlags(path)).toEqual({ DFIntExample: 12 })
	})

	test("keeps edits that run at the same time", async () => {
		await Promise.all([
			editFlags(path, flags => {
				flags.FFlagFirst = "True"
			}),
			editFlags(path, flags => {
				flags.FFlagSecond = "True"
			}),
		])

		const flags = await readFlags(path)
		expect(flags.FFlagFirst).toBe("True")
		expect(flags.FFlagSecond).toBe("True")
	})

	test("carries on after a failed edit", async () => {
		await expect(
			editFlags(path, () => {
				throw new Error("refused")
			})
		).rejects.toThrow("refused")

		await editFlags(path, flags => {
			flags.FFlagAfter = "True"
		})
		expect((await readFlags(path)).FFlagAfter).toBe("True")
	})
})
