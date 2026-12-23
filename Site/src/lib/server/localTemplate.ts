/**
 * Reads a compiled script from the gitignored data directory for a test, or returns undefined if the test should be skipped.
 * The copy is made by hand from the 2013 repository, so it can be older than the code being tested. That's a problem with the machine rather than the code, so it's logged instead of failing.
 */
export async function localTemplate(
	path: string,
	placeholders: readonly string[]
): Promise<string | undefined> {
	const file = Bun.file(path)
	if (!(await file.exists())) return

	const template = await file.text()
	const missing = placeholders.filter(
		name => !new RegExp(`\\b_${name}\\b`).test(template)
	)
	if (missing.length === 0) return template

	console.warn(
		`Skipping ${path}: it has no ${missing.map(name => `_${name}`).join(", ")}. Compile the 2013 repository and copy its output again.`
	)
}
