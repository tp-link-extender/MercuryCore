import config from "#lib/server/config.ts"

function startSurreal(rootPassword: string): void {
	// Kept on globalThis rather than in this module: dev-server reloads re-run the module, and a second start would fail on the database's lock and exit the server
	if (globalThis.mercurySurrealStarted) return
	globalThis.mercurySurrealStarted = true
	console.log("Starting SurrealDB...")

	try {
		const proc = Bun.spawn(
			[
				"surreal",
				"start",
				"--bind=127.0.0.1:8000",
				"surrealkv://data/surreal",
			],
			{
				cwd: "..",
				// Passed in the environment rather than as arguments, which other users can see in `ps`. Only used if the store has no root user yet.
				env: {
					...process.env,
					SURREAL_PASS: rootPassword,
					SURREAL_USER: "root",
				},
				// Inherited rather than piped, so a busy database can never fill an unread pipe and block
				stderr: "inherit",
				stdout: "inherit",
			}
		)

		process.on("exit", () => {
			console.log("Shutting down SurrealDB...")
			proc.kill()
		})

		void proc.exited.then(() => {
			console.error("SurrealDB process exited unexpectedly.")
			process.exit(1)
		})
	} catch {
		console.error(
			"Failed to start SurrealDB. Please make sure it is installed and accessible as `surreal`."
		)
		console.error(`https://docs.${config.Domain}/install/surrealdb/`)
		process.exit(1)
	}
}

export default startSurreal

declare global {
	var mercurySurrealStarted: boolean | undefined
}
