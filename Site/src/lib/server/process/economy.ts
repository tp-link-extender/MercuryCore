import config from "#lib/server/config.ts"
import { ECONOMY_KEY } from "$app/env/private"

const cwd = "../Economy"
const name = `Economy${process.platform === "win32" ? ".exe" : ""}`
const path = `${cwd}/${name}`

async function needsBuild(): Promise<boolean> {
	const binary = Bun.file(path)
	if (!(await binary.exists())) return true

	// A stale service can still list sales while missing the route that edits them.
	const built = binary.lastModified
	const sources = new Bun.Glob("**/*.{go,mod,sum}")
	for await (const file of sources.scan({ cwd })) {
		if (file.endsWith("_test.go")) continue
		if (Bun.file(`${cwd}/${file}`).lastModified > built) return true
	}
	return false
}

async function startEconomy(): Promise<void> {
	// Kept on globalThis rather than in this module, for the same reason as the SurrealDB start
	if (globalThis.mercuryEconomyStarted) return
	globalThis.mercuryEconomyStarted = true

	if (await needsBuild()) {
		console.log("Building the Economy service with Go...")
		try {
			const exitCode = await Bun.spawn(["go", "build"], { cwd }).exited
			// a failed build still resolves exited, so it has to be checked rather than caught
			if (exitCode !== 0)
				throw new Error(`go build exited with ${exitCode}`)
		} catch {
			console.error(
				"The attempt to automatically build the Economy service failed. Please build the service automatically, by navigating to the Economy folder and running `go build`, or make sure Go is installed and accessible as `go`."
			)
			console.error(`https://docs.${config.Domain}/install/go/`)
			process.exit(1)
		}
	}

	console.log(`Starting Economy service (${path})...`)
	const proc = Bun.spawn([`./${name}`], {
		cwd,
		// Explicit rather than inherited: vite dev does not forward .env values to spawned children
		env: { ...process.env, ECONOMY_KEY: ECONOMY_KEY ?? "" },
		// Inherited rather than piped, so a busy service can never fill an unread pipe and block
		stderr: "inherit",
		stdout: "inherit",
	})

	process.on("exit", () => {
		console.log("Shutting down Economy service...")
		proc.kill()
	})

	void proc.exited.then(() => {
		console.error("Economy service process exited unexpectedly.")
		process.exit(1)
	})
}

export default startEconomy

declare global {
	var mercuryEconomyStarted: boolean | undefined
}
