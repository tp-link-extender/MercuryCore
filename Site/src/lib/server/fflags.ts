/** Client settings, by name, as the client reads them. Numbers stay numbers, as some flags are read that way. */
export interface Flags {
	[_: string]: string | number | boolean
}

/**
 * The file that the client settings routes serve. It's read on every request, rather than imported, so that the admin panel's changes reach clients without a rebuild.
 * The path is relative to the Site, which is the server's working directory, as ../data is.
 */
export const settingsPath = "src/routes/api/settings.json"

/** Edits run one after another, so two admins saving at once cannot overwrite each other's flags. */
let queue: Promise<unknown> = Promise.resolve()

/** Reads the flags in a settings file. */
export const readFlags = async (path: string): Promise<Flags> =>
	(await Bun.file(path).json()) as Flags

/**
 * Edits the flags in a settings file, and saves them.
 * @param path The settings file to edit.
 * @param edit Changes the flags in place, and returns a result for the caller.
 * @returns The result of edit.
 */
export function editFlags<T>(
	path: string,
	edit: (flags: Flags) => T
): Promise<T> {
	const edited = queue.then(async () => {
		const flags = await readFlags(path)
		const result = edit(flags)
		await Bun.write(path, `${JSON.stringify(flags, null, "\t")}\n`)
		return result
	})
	queue = edited.catch(() => undefined)
	return edited
}
