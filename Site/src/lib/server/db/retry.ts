const retriable = "This transaction can be retried"
const transactionStart = /^\s*(?:#[^\n]*\n\s*)*BEGIN\s+TRANSACTION\b/i

/**
 * Whether retrying this SQL can't duplicate a side effect that already committed.
 * A conflict aborts an explicit transaction, and a single statement is its own transaction, so both can run again safely.
 * In a multi-statement query with no transaction, an earlier statement may have committed before a later one conflicted, so running the whole query again would repeat it.
 */
const retrySafe = (sql: string): boolean => {
	if (transactionStart.test(sql)) return true

	const statements = sql
		.split(";")
		.filter(part => part.trim() && !part.trim().startsWith("#"))
	return statements.length <= 1
}

/**
 * Runs a database operation again once if SurrealDB asks for the transaction to be retried.
 * When the SQL is given, it is only retried if doing so is safe; see retrySafe.
 * This has no imports so that it can be used by the connection code as well as the query layer.
 * @param run The operation to run, which is run again if it fails with a retriable error.
 * @param sql The query being run, used to decide whether a retry is safe.
 * @returns The result of the operation.
 */
export const retryOnConflict = async <T>(
	run: () => PromiseLike<T>,
	sql?: string
): Promise<T> => {
	try {
		return await run()
	} catch (err) {
		if (!(err instanceof Error) || !err.message.endsWith(retriable))
			throw err
		if (sql !== undefined && !retrySafe(sql)) throw err
		console.log("Retrying query:", err.message)
	}
	return run()
}
