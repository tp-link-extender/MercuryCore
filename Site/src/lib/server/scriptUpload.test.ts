import { expect, test } from "bun:test"
import { scriptUploadMaxBytes } from "#lib/scriptUpload.ts"
import { decodeScriptSource, scriptUploadProblem } from "./scriptUpload.ts"

const bytes = (source: string): ArrayBuffer =>
	new TextEncoder().encode(source).buffer

test("accepts nonempty UTF-8 Lua source without modifying it", () => {
	const source = '\uFEFF-- café\r\nprint("hello")\n'
	expect(decodeScriptSource(bytes(source))).toBe(source)
	expect(
		scriptUploadProblem(new File([source], "test.LUA"), bytes(source))
	).toBeUndefined()
	expect(
		scriptUploadProblem(new File([source], "test.txt"), bytes(source))
	).toBeDefined()
})

test("rejects empty, binary, invalid UTF-8, oversized and deceptive source", () => {
	for (const source of [
		"",
		" \t\n",
		"\u001BLua",
		"print()\u0000",
		"print()\u202E",
		"\u2066script\u2069",
	])
		expect(decodeScriptSource(bytes(source))).toBeUndefined()
	expect(decodeScriptSource(Uint8Array.of(0xc0, 0xaf).buffer)).toBeUndefined()
	expect(
		decodeScriptSource(bytes("a".repeat(scriptUploadMaxBytes + 1)))
	).toBeUndefined()
	expect(
		decodeScriptSource(bytes("a".repeat(scriptUploadMaxBytes)))
	).toHaveLength(scriptUploadMaxBytes)
})
