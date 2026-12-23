import { expect, test } from "bun:test"
import { scriptPreviewPages } from "./scriptPreview.ts"

test("keeps small and empty previews intact", () => {
	expect(scriptPreviewPages("-- Lua source\r\n")).toEqual([
		"-- Lua source\r\n",
	])
	expect(scriptPreviewPages("")).toEqual([])
})

test.each(["😀", "\r\n"])("preserves %s across a preview boundary", ending => {
	const source = `a${"x".repeat(65534)}${ending}last page`
	const pages = scriptPreviewPages(source)
	expect(pages).toHaveLength(2)
	expect(pages[1]).toBe(`${ending}last page`)
	expect(pages.join("")).toBe(source)
})

test("bounds a large preview and prefers complete lines", () => {
	const line = `${"x".repeat(1200)}\r\n`
	const source = line.repeat(8000)
	const pages = scriptPreviewPages(source)
	expect(pages.length).toBeGreaterThan(1)
	expect(
		pages.every(page => page.length <= 65536 && page.endsWith("\r\n"))
	).toBe(true)
	expect(pages.join("")).toBe(source)
})
