import { retryOnConflict } from "#lib/server/db/retry.ts"
import { db } from "#lib/server/surreal.ts"

/** The values a query refers to as `$names`. */
export interface Bindings {
	[_: string]: unknown
}

/**
 * Runs SurrealQL and returns one result per statement, retrying once if SurrealDB asks for it.
 * This is the only way route and library code should query the database. It is named dbQuery because SvelteKit's remote functions already export query.
 * @param sql The SurrealQL to run, usually imported from a .surql file.
 * @param bindings The values the query refers to as $names.
 * @returns A tuple with one result per statement.
 * @example
 * const [[user]] = await dbQuery<User[][]>(userQuery, { username })
 */
// The return type is inferred because the SDK's result is a mapped type over R, which TypeScript only resolves for concrete R. Inferring it gives callers the same type as db.query.
export const dbQuery = <R extends unknown[] = unknown[]>(
	sql: string,
	bindings?: Bindings
) => retryOnConflict(() => db.query<R>(sql, bindings), sql)

/**
 * Runs SurrealQL and returns the first row of the first statement, for queries that return one record or none.
 * @param sql The SurrealQL to run, usually imported from a .surql file.
 * @param bindings The values the query refers to as $names.
 * @returns The first row, or undefined when the query returned none.
 * @example
 * const asset = await dbQueryOne<Asset>(assetQuery, { asset: Record("asset", id) })
 */
export const dbQueryOne = async <R>(
	sql: string,
	bindings?: Bindings
): Promise<R | undefined> => {
	const [[row]] = await dbQuery<(R | null)[][]>(sql, bindings)
	return row ?? undefined
}

/**
 * Extracts a transaction's RETURN value from dbQuery results. Transactional
 * .surql files end with RETURN ...; COMMIT TRANSACTION;, and the SDK includes
 * COMMIT's own result last, so the value asked for is the one before it.
 * @param results The array returned by dbQuery for a transactional query.
 * @returns The RETURN value, or undefined when there is none.
 */
export const txValue = <T>(results: readonly T[]): T | undefined =>
	results.at(-2)
