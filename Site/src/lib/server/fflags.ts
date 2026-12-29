import { dbQuery } from "#lib/server/db/query.ts"
import { coerceFlag } from "./coerceFlag.ts"
import listQuery from "./db/flags/list.surql"
import removeQuery from "./db/flags/remove.surql"
import seedQuery from "./db/flags/seed.surql"
import seededQuery from "./db/flags/seeded.surql"
import setQuery from "./db/flags/set.surql"

/** Client settings, by name, as the client reads them. Numbers stay numbers, as some flags are read that way. */
export interface Flags {
	[_: string]: string | number | boolean
}

interface FlagRow {
	name: string
	value: string | number | boolean
}

/** The committed settings file. It seeds the database once, and is not written to after that. */
export const seedPath = "src/routes/api/settings.json"

let seeding: Promise<void> | undefined

/** Copies the committed settings file into the database, once. A flag removed later stays removed, even after a restart. */
const seedOnce = async (): Promise<void> => {
	const [seeded] = await dbQuery<unknown[][]>(seededQuery)
	if (seeded.length > 0) return

	const parsed: unknown = await Bun.file(seedPath).json()
	if (typeof parsed !== "object" || parsed === null)
		throw new Error(`Seed flags in ${seedPath} must be a JSON object`)
	const flags: Flags = {}
	for (const [name, value] of Object.entries(parsed))
		if (
			typeof value === "string" ||
			typeof value === "number" ||
			typeof value === "boolean"
		)
			flags[name] = value
	const rows = Object.entries(flags).map(([name, value]) => ({ name, value }))
	await dbQuery(seedQuery, { flags: rows })
}

// Done once per process. A failed attempt is forgotten, so the next request tries again
const ensureSeeded = (): Promise<void> => {
	seeding ??= seedOnce().catch(err => {
		seeding = undefined
		throw err
	})
	return seeding
}

/** Reads every client setting. */
export const loadFlags = async (): Promise<Flags> => {
	await ensureSeeded()
	const [rows] = await dbQuery<FlagRow[][]>(listQuery)
	return Object.fromEntries(rows.map(row => [row.name, row.value]))
}

/**
 * Sets a client setting, keeping its type where it can (see coerceFlag).
 * @param name The flag's name.
 * @param raw The value the admin entered.
 */
export const setFlag = async (name: string, raw: string): Promise<void> => {
	const current = (await loadFlags())[name]
	await dbQuery(setQuery, { name, value: coerceFlag(current, raw) })
}

/**
 * Removes a client setting.
 * @returns Whether the flag existed.
 */
export const removeFlag = async (name: string): Promise<boolean> => {
	await ensureSeeded()
	const [removed] = await dbQuery<FlagRow[][]>(removeQuery, { name })
	return removed.length > 0
}

// Legacy hosts log credentials and save contents at verbose levels, including on older databases.
export const clientFlags = async (): Promise<Flags> => ({
	...(await loadFlags()),
	FLogDataStore: "0",
})
