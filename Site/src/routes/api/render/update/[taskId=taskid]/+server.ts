import { rm } from "node:fs/promises"
import { error } from "@sveltejs/kit"
import {
	assetThumbnailCurrent,
	saveAssetThumbnail,
} from "#lib/server/assetThumbnail.ts"
import { bearerMatches } from "#lib/server/bearer.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import {
	completeRender,
	failRender,
	markRendering,
	publishThumbnail,
	renderTask,
} from "#lib/server/db/renders.ts"
import { assetThumbnailPath } from "#lib/server/images.ts"
import {
	InvalidThumbnailError,
	savePlaceThumbnail,
} from "#lib/server/placeThumbnail.ts"
import { parseRenderUpdate } from "#lib/server/renderUpdate.ts"
import { withAssetPublication } from "#lib/server/stagedAssetFile.ts"
import { ORBITER_KEY } from "$app/env/private"
import type { RequestEvent } from "./$types"

export async function POST({ params, request }: RequestEvent) {
	// get bearer token from header instead of insecure url
	if (!bearerMatches(request, ORBITER_KEY, "ORBITER_KEY")) error(403, "Stfu")

	const task = await renderTask(params.taskId)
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
	const parse = async (content: Uint8Array) => {
		try {
			return parseRenderUpdate(content)
		} catch {
			if (
				task.type === "Place" ||
				task.type === "Mesh" ||
				task.type === "Model"
			)
				await failRender(params.taskId)
			error(400, "Malformed render update")
		}
	}

	const {
		body: clickBody,
		head: clickHead,
		status,
	} = await parse(new Uint8Array(await request.bytes()))

	if (status === "Error") {
		await failRender(params.taskId)
		return new Response()
	}
	if (status === "Rendering") {
		await markRendering(params.taskId)
		return new Response()
	}
	if (status !== "Completed") return new Response()

	if (task.type === "Place") {
		const placeId = task.relativeId
		try {
			if (
				typeof placeId !== "number" ||
				!Number.isSafeInteger(placeId) ||
				!clickBody ||
				clickHead
			)
				throw new InvalidThumbnailError("Invalid place thumbnail")
			await savePlaceThumbnail(placeId, clickBody, version =>
				publishThumbnail(params.taskId, placeId, version)
			)
		} catch (err) {
			await failRender(params.taskId)
			if (err instanceof InvalidThumbnailError) error(400, err.message)
			throw err
		}
		return new Response()
	}

	const model =
		task.type === "Model" ? await assetFind(Number(relativeId)) : undefined
	if (task.type === "Model" && !model) {
		await failRender(params.taskId)
		return new Response()
	}
	if (
		task.type === "Mesh" ||
		(task.type === "Model" && (task.fileVersion || model?.type === 10))
	) {
		const assetId = task.relativeId
		const assetType = task.type === "Mesh" ? 4 : 10
		const version = task.fileVersion ?? undefined
		try {
			if (
				typeof assetId !== "number" ||
				!Number.isSafeInteger(assetId) ||
				assetId < 1 ||
				(version !== undefined && !/^[a-f0-9]{64}$/.test(version)) ||
				!clickBody ||
				clickHead
			)
				throw new InvalidThumbnailError("Invalid asset thumbnail")
			// A rendered asset is tied to the uploaded bytes by their hash, so a stale result cannot replace a newer thumbnail.
			const path = assetThumbnailPath(assetId, version)
			await withAssetPublication(
				assetId,
				async () => {
					const current = await renderTask(params.taskId)
					if (
						!current ||
						current.status === "Error" ||
						current.status === "Completed"
					)
						return false
					const published = await saveAssetThumbnail(
						path,
						clickBody,
						async () =>
							assetThumbnailCurrent(
								await assetFind(assetId),
								assetType,
								version
							)
					)
					if (!published) {
						await failRender(params.taskId)
						return false
					}
					if (!(await assetFind(assetId))) {
						await rm(path, { force: true })
						await failRender(params.taskId)
						return false
					}
					await completeRender(params.taskId)
					return true
				},
				true
			)
		} catch (err) {
			await failRender(params.taskId)
			if (err instanceof InvalidThumbnailError) error(400, err.message)
			throw err
		}
		return new Response()
	}

	const getPath = (name: string) =>
		task.type === "Avatar"
			? `../data/avatars/${relativeId}${name && "-"}${name}.png`
			: `../data/thumbnails/${relativeId}${name && "-"}${name}`
	const write = (input: Uint8Array, name = "") =>
		Bun.write(getPath(name), input) // much better than base64

	// you're such a clickhead
	if (clickHead && clickBody)
		await Promise.all([write(clickHead, "head"), write(clickBody, "body")])
	else if (clickBody) await write(clickBody)

	await completeRender(params.taskId)
	return new Response()
}
