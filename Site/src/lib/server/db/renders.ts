import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { db, Record } from "#lib/server/surreal.ts"
import completeQuery from "./renders/complete.surql"
import countsQuery from "./renders/counts.surql"
import createQuery from "./renders/create.surql"
import lastPingQuery from "./renders/lastPing.surql"
import pingQuery from "./renders/ping.surql"
import queueQuery from "./renders/queue.surql"
import statusQuery from "./renders/status.surql"
import taskQuery from "./renders/task.surql"

export type RenderType =
	| "Clothing"
	| "Avatar"
	| "Model"
	| "Mesh"
	| "Package"
	| "Torso"
	| "LeftArm"
	| "RightArm"
	| "LeftLeg"
	| "RightLeg"
export type Status = "Pending" | "Rendering" | "Completed" | "Error"

// Asset types that render as a model, clothing item or close-up of a body part
const assetRenderTypes: Readonly<{ [_: number]: RenderType }> = Object.freeze({
	8: "Model",
	11: "Clothing",
	12: "Clothing",
	27: "Torso",
	28: "RightArm",
	29: "LeftArm",
	30: "LeftLeg",
	31: "RightLeg",
})

/**
 * Finds the render type for an asset from its type.
 * @param packages Whether packages render on their own, which they don't when rendered as part of creating them.
 */
export const renderTypeOf = (
	type: number,
	packages = true
): RenderType | undefined =>
	type === 32 && packages ? "Package" : assetRenderTypes[type]

export interface RenderTask {
	relativeId: number
	type:
		| "Clothing"
		| "Avatar"
		| "Package"
		| "Torso"
		| "LeftArm"
		| "RightArm"
		| "LeftLeg"
		| "RightLeg"
}

/**
 * Finds the status of a render of this asset or avatar that is pending or rendering, if there is one.
 * @param relativeId The id of the asset, or the user for an avatar.
 * @param renderType The kind of render.
 * @returns The status, or undefined if there is no such render.
 */
export async function activeRenderStatus(
	relativeId: string | number,
	renderType: RenderType
): Promise<Status | undefined> {
	// oxlint-disable-next-line unicorn/no-unreadable-array-destructuring -- query returns [begin, let, if, select]
	const [, , , render] = await dbQuery<{ status: Status }[]>(statusQuery, {
		relativeId,
		renderType,
	})
	return render?.status
}

/**
 * Creates a pending render record.
 * @returns The id of the new render, which the RCCService proxy uses to report back.
 */
export async function createRender(
	relativeId: string | number,
	renderType: RenderType
): Promise<string> {
	const results = await dbQuery<string[]>(createQuery, {
		relativeId,
		renderType,
	})
	const renderId = txValue(results)
	if (!renderId) throw new Error("Failed to create render record")
	return renderId
}

export async function failRender(id: string): Promise<void> {
	await db.update(Record("render", id)).merge({ status: "Error" })
}

export async function markRendering(id: string): Promise<void> {
	await db.update(Record("render", id)).merge({ status: "Rendering" })
}

export async function completeRender(id: string): Promise<void> {
	await dbQuery(completeQuery, { render: Record("render", id) })
}

export function renderTask(id: string): Promise<RenderTask | undefined> {
	return dbQueryOne<RenderTask>(taskQuery, { render: Record("render", id) })
}

export async function pingRenderer(): Promise<void> {
	await dbQuery(pingQuery)
}

export interface QueuedRender {
	asset?: { id: number; name: string }
	completed: string | null
	created: string
	id: number
	relativeId: number
	status: Status
	type: RenderType
	user?: BasicUser
}

/** Lists the renders, newest first, for the render queue. */
export async function renderQueueOf(): Promise<QueuedRender[]> {
	const [queue] = await dbQuery<QueuedRender[][]>(queueQuery)
	return queue
}

/** Finds when the render service last checked in. */
export async function lastRenderPing(): Promise<string> {
	const [ping] = await dbQuery<string[]>(lastPingQuery)
	return ping
}

export interface RenderCounts {
	completed: number
	failed: number
	pending: number
}

/** Counts the renders that have completed, failed, or are still waiting or rendering. */
export async function renderCounts(): Promise<RenderCounts> {
	const [rows] =
		await dbQuery<{ status: Status; total: number }[][]>(countsQuery)
	const countOf = (...statuses: Status[]): number =>
		rows
			.filter(row => statuses.includes(row.status))
			.reduce((sum, row) => sum + row.total, 0)

	return {
		completed: countOf("Completed"),
		failed: countOf("Error"),
		pending: countOf("Pending", "Rendering"),
	}
}
