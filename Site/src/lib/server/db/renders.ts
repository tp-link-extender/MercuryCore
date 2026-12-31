import type { RenderType } from "#lib/renderTypes.ts"
import { dbQuery, dbQueryOne, txValue } from "#lib/server/db/query.ts"
import { Record } from "#lib/server/surreal.ts"
import { hashToken } from "#lib/server/token.ts"
import assetDownloadQuery from "./renders/assetDownload.surql"
import avatarQuery from "./renders/avatar.surql"
import completeQuery from "./renders/complete.surql"
import countsQuery from "./renders/counts.surql"
import createQuery from "./renders/create.surql"
import downloadQuery from "./renders/download.surql"
import expireQuery from "./renders/expire.surql"
import failQuery from "./renders/fail.surql"
import publishQuery from "./renders/publish.surql"
import queueQuery from "./renders/queue.surql"
import renderingQuery from "./renders/rendering.surql"
import statusQuery from "./renders/status.surql"
import taskQuery from "./renders/task.surql"

export type { RenderType } from "#lib/renderTypes.ts"
export type Status = "Pending" | "Rendering" | "Completed" | "Error"

export interface RenderTask {
	fileVersion?: string
	relativeId: number | string
	status: Status
	type: RenderType
}

/**
 * Finds the active render for this asset or avatar.
 * @param relativeId The id of the asset, or the user for an avatar.
 * @param renderType The kind of render.
 * @returns The task ID, or undefined if there is no active render.
 */
export async function activeRenderId(
	relativeId: string | number,
	renderType: RenderType
): Promise<string | undefined> {
	// oxlint-disable-next-line unicorn/no-unreadable-array-destructuring -- query returns [begin, let, if, select]
	const [, , , render] = await dbQuery<{ id: string; status: Status }[]>(
		statusQuery,
		{
			relativeId,
			renderType,
		}
	)
	return render?.status === "Error" ? undefined : render?.id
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
		(renderType === "Place" ||
			renderType === "Model" ||
			(renderType === "Mesh" && fileVersion)) &&
		(!downloadTicket || !Number.isSafeInteger(relativeId))
	)
		throw new Error(
			"A versioned render requires a numeric target ID and download ticket"
		)
	const results = await dbQuery<(string | false)[]>(createQuery, {
		automatic,
		downloadHash: downloadTicket ? hashToken(downloadTicket) : undefined,
		fileVersion: fileVersion ?? null,
		relativeId,
		renderType,
	})
	const renderId = txValue(results)
	if (renderId === false) return
	if (!renderId) throw new Error("Failed to create render record")
	return renderId
}

export async function publishAvatar(
	account: string,
	version: string,
	model: boolean
): Promise<{ published: boolean; previous?: string }> {
	const results = await dbQuery<{ published: boolean; previous?: string }[]>(
		avatarQuery,
		{
			account: Record("user", account),
			model,
			render: Record("render", version),
			version,
		}
	)
	const result = txValue(results)
	if (!result) throw new Error("Missing avatar publication result")
	return result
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

export const assetRenderDownloadHash = (
	id: string,
	assetId: number,
	renderType: "Model" | "Mesh",
	fileVersion?: string
): Promise<string | undefined> =>
	dbQueryOne<string>(assetDownloadQuery, {
		assetId,
		fileVersion: fileVersion ?? null,
		render: Record("render", id),
		renderType,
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
