import { Surreal, RecordId as SurrealRecordId, Table } from "surrealdb"
import config from "#lib/server/config.ts"
import { retryOnConflict } from "#lib/server/db/retry.ts"
import {
	type DatabaseCredentials,
	databaseCredentials,
	rootPassword,
} from "#lib/server/dbCredentials.ts"
import { setupDatabase } from "#lib/server/dbSetup.ts"
import initQuery from "#lib/server/init.surql"
import logo from "#lib/server/logo.ts" // because this is usually one of the first files loaded
import startEconomy from "#lib/server/process/economy.ts"
import startSurreal from "#lib/server/process/surreal.ts"
import { building } from "$app/env"
import {
	DATABASE_PASSWORD,
	DATABASE_ROOT_PASSWORD,
	DATABASE_USER,
	ECONOMY_KEY,
} from "$app/env/private"

// the Economy client reads its key from process.env (it is a standalone package); vite dev does not populate it there
if (ECONOMY_KEY && !process.env.ECONOMY_KEY)
	process.env.ECONOMY_KEY = ECONOMY_KEY

function credentials(): DatabaseCredentials {
	try {
		return databaseCredentials({ DATABASE_PASSWORD, DATABASE_USER })
	} catch (err) {
		console.error(err instanceof Error ? err.message : err)
		console.error(
			"Set DATABASE_PASSWORD (and optionally DATABASE_USER) in Site/.env. See Site/.env.example."
		)
		process.exit(1)
	}
}

const site = building ? null : credentials()
const url = new URL(`ws://${config.Database.Domain}`) // must be ws:// to prevent token expiration, http:// will expire after 1 hour by default

if (site) {
	if (config.Database.AutoStart)
		try {
			const root = rootPassword({ DATABASE_ROOT_PASSWORD })
			startSurreal(root)
			// The Site owns this instance, so it sets up its own user too
			await setupDatabase({
				addOnly: false,
				rootPassword: root,
				site,
				url,
			})
		} catch (e) {
			console.error(e instanceof Error ? e.message : e)
			console.error(
				"Failed to start or set up SurrealDB. Make sure it is installed and accessible as `surreal`, and that DATABASE_ROOT_PASSWORD is set in Site/.env."
			)
			process.exit(1)
		}
	if (config.Economy.AutoStart)
		try {
			await startEconomy()
		} catch (e) {
			console.log(e)
			console.error(
				"Failed to start the Economy service. Make sure it is built and accessible at Economy/Economy."
			)
			process.exit(1)
		}
}

await Bun.sleep(500)

export const db = new Surreal({
	codecOptions: {
		// SurrealDB dates would require custom serialisation/transformers, and we don't need the precision they provide
		useNativeDates: true,
	},
})

export const version = db.version.bind(db)

async function reconnect(creds: DatabaseCredentials) {
	for (let attempt = 0; ; attempt++)
		try {
			await db.close() // doesn't do anything if not connected
			console.log("connecting to database")
			await db.connect(url, {
				authentication: {
					database: "main",
					namespace: "main",
					password: creds.password,
					username: creds.user,
				},
				database: "main",
				namespace: "main",
			})
			console.log("reloaded", (await version()).version)
			break
		} catch (err) {
			console.error(
				"Failed to connect to database:",
				err instanceof Error ? err.message : err
			)
			if (attempt === 4)
				console.log(
					`Multiple connection attempts failed. Make sure the database is running, either locally or in a container, and is accessible at ${url}.`
				)
			console.log("Retrying connection in 1 second...")
			await Bun.sleep(1000)
		}
}

if (site) {
	await reconnect(site)
	await retryOnConflict(() => db.query(initQuery))
	// Reads enforce the deadline even between clean-ups.
	const cleanup = setInterval(async () => {
		try {
			await db.query("DELETE profileNote WHERE expires <= time::now()")
		} catch (error) {
			console.error("Failed to remove expired profile Notes", error)
		}
	}, 60_000)
	cleanup.unref()
	import.meta.hot?.dispose(() => clearInterval(cleanup))
	logo()
}

export interface RecordIdTypes {
	asset: number
	auditLog: string
	banner: string
	comment: string
	created: string
	createdAsset: string
	dislikes: string
	follows: string
	forumCategory: string
	friends: string
	group: string
	hasSession: string
	imageAsset: string
	in: string
	likes: string
	moderation: string
	notification: string
	outfit: string
	place: number
	playHistory: string
	playing: string
	playRevocation: string
	posted: string
	profileNote: string
	recentlyWorn: string
	regKey: string
	render: string
	report: string
	request: string
	session: string
	stuff: string
	thumbnailCache: number
	used: string
	user: string
	wearing: string
}

// only Banner is used as a table handle; other tables go through Record() or surql
export const Banner = new Table("banner")

// Ensure type safety when creating record ids
export type RecordId<T extends keyof RecordIdTypes> = SurrealRecordId<T>

/**
 * Returns a record id object for a given table and id.
 * @param table The table to get the record id for.
 * @param id The id of the record.
 * @returns a Record object.
 */
export const Record = <T extends keyof RecordIdTypes>(
	table: T,
	id: RecordIdTypes[T]
) => new SurrealRecordId(table, id)
