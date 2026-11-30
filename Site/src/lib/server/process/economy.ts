const cwd = "../Economy"
const name = `Economy${process.platform === "win32" ? ".exe" : ""}`
const path = `${cwd}/${name}`

let started = false

const startEconomy = async () => {
	if (started) return
	started = true

	if (!(await Bun.file(path).exists())) {
		console.log(
			"Economy service does not exist. Attempting to build it with Go..."
		)
		try {
			const exitCode = await Bun.spawn(["go", "build"], { cwd }).exited
			// a failed build still resolves exited, so it has to be checked rather than caught
			if (exitCode !== 0)
				throw new Error(`go build exited with ${exitCode}`)
		} catch {
			console.error(
				"The attempt to automatically build the Economy service failed. Please build the service automatically, by navigating to the Economy folder and running `go build`, or make sure Go is installed and accessible as `go`."
			)
			console.error("https://docs.mercs.dev/install/go/")
			process.exit(1)
		}
	}

	console.log(`Starting Economy service (${path})...`)
	const proc = Bun.spawn([`./${name}`], {
		cwd,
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
