import { rm } from "node:fs/promises"
import { error } from "@sveltejs/kit"
import {
	assetThumbnailCurrent,
	saveAssetThumbnail,
} from "#lib/server/assetThumbnail.ts"
import { avatarModel } from "#lib/server/avatarModel.ts"
import { bearerMatches } from "#lib/server/bearer.ts"
import { savePreview } from "#lib/server/catalogPreview.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import {
	completeRender,
	failRender,
	markRendering,
	publishAvatar,
	publishThumbnail,
	type RenderTask,
	renderTask,
} from "#lib/server/db/renders.ts"
import {
	assetThumbnailPath,
	avatarPath,
	removeAvatarFiles,
} from "#lib/server/images.ts"
import {
	InvalidThumbnailError,
	savePlaceThumbnail,
} from "#lib/server/placeThumbnail.ts"
import {
	parseRenderUpdate,
	type RenderUpdate,
} from "#lib/server/renderUpdate.ts"
import { withAssetPublication } from "#lib/server/stagedAssetFile.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

/** Place, mesh and model renders fail at once when their result can't be used, so that they can be requested again. */
const failsWhenRefused = ({ type }: RenderTask): boolean =>
	type === "Avatar" ||
	type === "Preview" ||
	type === "Place" ||
	type === "Mesh" ||
	type === "Model"

/** Saves a render's result, failing the render if that isn't possible. */
async function saveOrFail(
	taskId: string,
	save: () => Promise<void>
): Promise<void> {
	try {
		await save()
	} catch (err) {
		await failRender(taskId)
		if (err instanceof InvalidThumbnailError) error(400, err.message)
		throw err
	}
}

async function savePlaceRender(
	taskId: string,
	placeId: RenderTask["relativeId"],
	{ body, head }: RenderUpdate
): Promise<void> {
	if (
		typeof placeId !== "number" ||
		!Number.isSafeInteger(placeId) ||
		!body ||
		head
	)
		throw new InvalidThumbnailError("Invalid place thumbnail")
	await savePlaceThumbnail(placeId, body, version =>
		publishThumbnail(taskId, placeId, version)
	)
}

/** Saves the render of a mesh or a model, whose thumbnail is only used for the version of the asset that was rendered. */
async function saveVersionedRender(
	taskId: string,
	{ fileVersion, relativeId: assetId, type }: RenderTask,
	{ body, head }: RenderUpdate
): Promise<void> {
	const version = fileVersion ?? undefined
	if (
		typeof assetId !== "number" ||
		!Number.isSafeInteger(assetId) ||
		assetId < 1 ||
		(version !== undefined && !/^[a-f0-9]{64}$/.test(version)) ||
		!body ||
		head
	)
		throw new InvalidThumbnailError("Invalid asset thumbnail")
	const assetType = type === "Mesh" ? 4 : 10
	// A rendered asset is tied to the uploaded bytes by their hash, so a stale result cannot replace a newer thumbnail.
	const path = assetThumbnailPath(assetId, version)
	await withAssetPublication(
		assetId,
		async () => {
			const current = await renderTask(taskId)
			if (
				!current ||
				current.status === "Error" ||
				current.status === "Completed"
			)
				return false
			const published = await saveAssetThumbnail(path, body, async () =>
				assetThumbnailCurrent(
					await assetFind(assetId),
					assetType,
					version
				)
			)
			if (!published) {
				await failRender(taskId)
				return false
			}
			if (!(await assetFind(assetId))) {
				await rm(path, { force: true })
				await failRender(taskId)
				return false
			}
			await completeRender(taskId)
			return true
		},
		true
	)
}

async function saveAvatar(
	account: string,
	taskId: string,
	{ body, head, scene }: RenderUpdate
): Promise<void> {
	if (!head || !body) throw new InvalidThumbnailError("Missing avatar images")
	const path = avatarPath(account, taskId)
	const model = scene
		? await avatarModel(scene).catch(err => {
				console.error("Avatar model conversion failed", err)
				return undefined
			})
		: undefined
	await Promise.all([
		Bun.write(`${path}-head.png`, head),
		Bun.write(`${path}-body.png`, body),
		model && Bun.write(`${path}.glb`, model),
	])
	const result = await publishAvatar(account, taskId, !!model)
	if (result.previous !== taskId)
		await removeAvatarFiles(
			account,
			result.published ? result.previous : taskId
		)
}

/** Saves an asset without versions. */
async function saveRender(
	relativeId: string,
	{ body, head }: RenderUpdate
): Promise<void> {
	const getPath = (name: string) =>
		`../data/thumbnails/${relativeId}${name && "-"}${name}`
	const write = (input: Uint8Array, name = "") =>
		Bun.write(getPath(name), input) // much better than base64

	// you're such a clickhead
	if (head && body)
		await Promise.all([write(head, "head"), write(body, "body")])
	else if (body) await write(body)
}

export async function POST({ params, request }: RequestEvent) {
	// get bearer token from header instead of insecure url
	if (!bearerMatches(request, ORBITER_KEY, "ORBITER_KEY")) error(403, "Stfu")

	const { taskId } = params
	const task = await renderTask(taskId)
	if (!task) error(404, "Task not found")
	if (task.status === "Error" || task.status === "Completed")
		return new Response()

	// Render targets are numeric asset ids or generated user ids; anything else must never reach a file path
	const relativeId = String(task.relativeId)
	if (!/^\d+$/.test(relativeId) && !/^[0-9a-z]{20}$/.test(relativeId))
		error(400, "Invalid render task")

	// More stuff is done with the proxy now, so we don't need to gunzip it
	// content has the following format:
	// {status}
	// {bodylen [4]}{headlen [4]}{body}{head}
	const content = new Uint8Array(await request.bytes())
	let update: RenderUpdate
	try {
		update = parseRenderUpdate(content)
	} catch {
		if (failsWhenRefused(task)) await failRender(taskId)
		error(400, "Malformed render update")
	}

	if (update.status === "Error") {
		await failRender(taskId)
		return new Response()
	}
	if (update.status === "Rendering") {
		await markRendering(taskId)
		return new Response()
	}
	if (update.status !== "Completed") return new Response()

	if (task.type === "Preview") {
		await saveOrFail(taskId, () => savePreview(taskId, update))
		return new Response()
	}

	if (task.type === "Place") {
		await saveOrFail(taskId, () =>
			savePlaceRender(taskId, task.relativeId, update)
		)
		return new Response()
	}

	const model =
		task.type === "Model" ? await assetFind(Number(relativeId)) : undefined
	if (task.type === "Model" && !model) {
		await failRender(taskId)
		return new Response()
	}
	if (
		task.type === "Mesh" ||
		(task.type === "Model" && (task.fileVersion || model?.type === 10))
	) {
		await saveOrFail(taskId, () =>
			saveVersionedRender(taskId, task, update)
		)
		return new Response()
	}

	if (task.type === "Avatar") {
		await saveOrFail(taskId, () => saveAvatar(relativeId, taskId, update))
		return new Response()
	}
	await saveRender(relativeId, update)
	await completeRender(taskId)
	return new Response()
}
