import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

export const surreal = process.env.SURREAL_BIN || Bun.which("surreal")

// The SQL shell saves history in its working directory.
export function runQueries(query: string): unknown[] {
	if (!surreal) throw new Error("Set SURREAL_BIN to the SurrealDB executable")
	const cwd = mkdtempSync(join(tmpdir(), "mercury-test-"))
	try {
		const result = Bun.spawnSync({
			cmd: [
				surreal,
				"sql",
				"-e",
				"memory",
				"--ns",
				"test",
				"--db",
				"test",
				"--json",
			],
			cwd,
			stdin: Buffer.from(`${query.replaceAll(/\s+/g, " ")}\n`),
		})
		const output = result.stdout.toString()
		const rows = /\[.*\]/.exec(output)?.[0]
		if (!rows) throw new Error(output || result.stderr.toString())
		const parsed: unknown = JSON.parse(rows)
		if (!Array.isArray(parsed)) throw new TypeError(output)
		return parsed
	} finally {
		rmSync(cwd, { force: true, recursive: true })
	}
}
