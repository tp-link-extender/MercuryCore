import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { hashSessionToken } from "#lib/server/sessionToken.ts"
import { Record } from "#lib/server/surreal.ts"
import completeQuery from "./renders/complete.surql"
import countsQuery from "./renders/counts.surql"
import createQuery from "./renders/create.surql"
import downloadQuery from "./renders/download.surql"
import expireQuery from "./renders/expire.surql"
import failQuery from "./renders/fail.surql"
import meshDownloadQuery from "./renders/meshDownload.surql"
import publishQuery from "./renders/publish.surql"
import queueQuery from "./renders/queue.surql"
import renderingQuery from "./renders/rendering.surql"
import statusQuery from "./renders/status.surql"
import taskQuery from "./renders/task.surql"

export type RenderType =
	| "Clothing"
	| "Avatar"
	| "Place"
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
	4: "Mesh",
	8: "Model",
	10: "Model",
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
	fileVersion?: string
	relativeId: number | string
	status: Status
	type: RenderType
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
	renderType: RenderType,
	downloadTicket?: string,
	automatic = false,
	fileVersion?: string
): Promise<string | undefined> {
	if (
		(renderType === "Place" || (renderType === "Mesh" && fileVersion)) &&
		(!downloadTicket || !Number.isSafeInteger(relativeId))
	)
		throw new Error(
			"A versioned render requires a numeric target ID and download ticket"
		)
	const results = await dbQuery<(string | false)[]>(createQuery, {
		automatic,
		downloadHash: downloadTicket
			? hashSessionToken(downloadTicket)
			: undefined,
		fileVersion: fileVersion ?? null,
		relativeId,
		renderType,
	})
	const renderId = txValue(results)
	if (renderId === false) return
	if (!renderId) throw new Error("Failed to create render record")
	return renderId
}

export async function failRender(id: string): Promise<void> {
	await dbQuery(failQuery, { render: Record("render", id) })
}

export async function markRendering(id: string): Promise<void> {
	await dbQuery(renderingQuery, { render: Record("render", id) })
}

export async function completeRender(id: string): Promise<void> {
	await dbQuery(completeQuery, { render: Record("render", id) })
}

export function renderTask(id: string): Promise<RenderTask | undefined> {
	return dbQueryOne<RenderTask>(taskQuery, { render: Record("render", id) })
}

export const renderDownloadHash = (
	id: string,
	placeId: number
): Promise<string | undefined> =>
	dbQueryOne<string>(downloadQuery, { placeId, render: Record("render", id) })

export const meshRenderDownloadHash = (
	id: string,
	assetId: number,
	fileVersion: string
): Promise<string | undefined> =>
	dbQueryOne<string>(meshDownloadQuery, {
		assetId,
		fileVersion,
		render: Record("render", id),
	})

export async function expirePlaceRenders(): Promise<void> {
	await dbQuery(expireQuery)
}

export interface ThumbnailPublication {
	previous?: string
	published: boolean
}

export async function publishThumbnail(
	id: string,
	placeId: number,
	version: string
): Promise<ThumbnailPublication> {
	const results = await dbQuery<ThumbnailPublication[]>(publishQuery, {
		place: Record("place", placeId),
		render: Record("render", id),
		version,
	})
	const result = txValue(results)
	if (!result) throw new Error("Missing thumbnail publication result")
	return result
}

export interface QueuedRender {
	asset?: { id: number; name: string }
	completed: string | null
	created: string
	id: string
	relativeId: number | string
	status: Status
	type: RenderType
	user?: BasicUser
}

/** Lists the renders, newest first, for the render queue. */
export async function renderQueueOf(): Promise<QueuedRender[]> {
	const [queue] = await dbQuery<QueuedRender[][]>(queueQuery)
	return queue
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
