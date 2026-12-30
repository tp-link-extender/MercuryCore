import {
	readResponse,
	type ScoreRow,
	type StoreOperation,
	type StoreRow,
	sortedResponse,
	validateStoreValue,
} from "../dataStore.ts"
import cancelPurge from "./dataStores/cancelPurge.surql"
import close from "./dataStores/close.surql"
import get from "./dataStores/get.surql"
import purge from "./dataStores/purge.surql"
import reservePurge from "./dataStores/reservePurge.surql"
import sorted from "./dataStores/sorted.surql"
import descending from "./dataStores/sortedDescending.surql"
import write from "./dataStores/write.surql"
import { dbQuery, dbQueryOne, txValue } from "./query.ts"

export const reserveSavedData = (
	id: number,
	name: string
): Promise<string | undefined> => dbQueryOne<string>(reservePurge, { id, name })

export async function cancelSavedDataPurge(
	id: number,
	purgeId: string
): Promise<void> {
	await dbQuery(cancelPurge, { id, purgeId })
}

export const purgeSavedData = async (
	id: number,
	name: string,
	purgeId: string
): Promise<boolean> =>
	txValue(await dbQuery<boolean[]>(purge, { id, name, purgeId })) === true

interface WriteResult {
	currentValue?: string
	data?: string
	error?: string
}

interface Failure {
	error: string
}
type StoreResult = { data: unknown } | WriteResult

export async function closeStore(id: number, launch: string): Promise<void> {
	await dbQuery(close, { id, launch })
}

export async function executeStore(
	request: StoreOperation,
	launch: string
): Promise<StoreResult> {
	const { store } = request
	const board = store[1] === "sorted" ? JSON.stringify(store) : null
	switch (request.operation) {
		case "get":
		case "getV2": {
			const rows = txValue(
				await dbQuery<(StoreRow[] | Failure)[]>(get, {
					keys: request.keys,
					launch,
					store,
				})
			)
			if (!rows) throw new Error("Missing DataStore read result")
			if (!Array.isArray(rows)) return rows
			// Older records may predate validation. Never return a malformed value as a miss.
			for (const row of rows) validateStoreValue(row.serialised)
			return readResponse(request, rows)
		}
		case "getSortedValues": {
			const rows = txValue(
				await dbQuery<(ScoreRow[] | Failure)[]>(
					request.ascending ? sorted : descending,
					{ ...request, board, launch }
				)
			)
			if (!rows) throw new Error("Missing ordered DataStore result")
			if (!Array.isArray(rows)) return rows
			return sortedResponse(request.limit, rows)
		}
		case "set":
		case "increment": {
			const result = txValue(
				await dbQuery<WriteResult[]>(write, {
					...request,
					board,
					byteLimit: 268435456,
					keyLimit: 100000,
					launch,
				})
			)
			if (!result) throw new Error("Missing DataStore write result")
			if (result.currentValue) validateStoreValue(result.currentValue)
			return result
		}
	}
}
