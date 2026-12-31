import fs from "node:fs"
import { resolve } from "node:path"
import config from "#lib/server/config.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import {
	activeRenderStatus,
	createRender,
	failRender,
	type RenderType,
	renderTask,
} from "#lib/server/db/renders.ts"
import { buildLoadscript } from "#lib/server/loadscript.ts"
import { submitRender } from "#lib/server/orbiter.ts"
import { waitForChange } from "#lib/server/waitForChange.ts"
import avatarScript from "./renderAvatar.lua?raw"
import { renderFileMatcher } from "./renderFileMatch.ts"

export type { RenderType, Status } from "#lib/server/db/renders.ts"

// How long a caller waits for a render to finish
const renderTimeout = 60_000

/**
 * Requests a render from the Orbiter
 * @param renderType The type of render to request: "Clothing", "Avatar", "Place", "Model", "Mesh", "Head", "Package", "Torso", "LeftArm", "RightArm", "LeftLeg", or "RightLeg".
 * @param relativeId If "Avatar", the id of the user to render their avatar, otherwise the id of the asset to render.
 * @param relativeName If "Avatar", the name of the user to render their avatar.
 * @param wait Whether to wait for the render to be completed before resolving.
 */
export default async function requestRender(
	f: typeof globalThis.fetch,
	renderType: RenderType,
	relativeId: string | number,
	relativeName = relativeId,
	wait = false
): Promise<void> {
	const status =
		renderType === "Avatar"
			? undefined
			: await activeRenderStatus(relativeId, renderType)
	if (status && status !== "Error") return
	const asset =
		renderType === "Mesh" || renderType === "Model"
			? await assetFind(Number(relativeId))
			: undefined
	if (asset?.type === 10 && asset.visibility !== "Visible") return
	const fileVersion = asset?.fileVersion
	await startRender(f, renderType, relativeId, {
		fileVersion,
		relativeName,
		wait,
	})
}

async function startRender(
	f: typeof fetch,
	renderType: RenderType,
	relativeId: string | number,
	{
		relativeName = relativeId,
		wait = false,
		automatic = false,
		fileVersion,
	}: {
		relativeName?: string | number
		wait?: boolean
		automatic?: boolean
		fileVersion?: string
	}
): Promise<void> {
	const place = renderType === "Place"
	const mesh = renderType === "Mesh"
	const downloadTicket =
		place || renderType === "Model" || (mesh && fileVersion)
			? crypto.randomUUID()
			: undefined
	const renderId = await createRender(
		relativeId,
		renderType,
		downloadTicket,
		automatic,
		fileVersion
	)
	if (!renderId) return

	// The Orbiter's loopback callback, which RCC posts render progress to (see the Orbiter contract)
	const pingUrl = `http://127.0.0.1:64990/ping/${renderId}`

	try {
		const scriptFile = Bun.file(
			`../data/server/render/render${renderType}.lua`
		)
		if (renderType !== "Avatar" && !(await scriptFile.exists()))
			throw new Error(`Script file for ${renderType} does not exist`)
		const scriptText =
			renderType === "Avatar" ? avatarScript : await scriptFile.text()
		if (mesh && !scriptText.includes("_MESH_LOCATION"))
			throw new Error(
				"Render script for Mesh must support _MESH_LOCATION"
			)
		const assetLocation = `https://${config.Domain}/asset?id=${relativeId}`
		const downloadLocation = downloadTicket
			? `${assetLocation}&render=${renderId}&downloadTicket=${downloadTicket}`
			: assetLocation
		const path = resolve(
			renderType === "Avatar" ? "../data/avatars" : "../data/thumbnails"
		)
		fs.mkdirSync(path, { recursive: true })

		const script = buildLoadscript(scriptText, {
			BASE_URL:
				renderType === "Avatar" ? config.DomainInsecure : config.Domain,
			PING_URL: pingUrl,
			...(place
				? {
						ASSET_ID: Number(relativeId),
						MAP_LOCATION: downloadLocation,
					}
				: {
						ASSET_ID: relativeName.toString(),
						RENDER_TYPE: renderType,
						...(mesh ? { MESH_LOCATION: downloadLocation } : {}),
						...(renderType === "Model"
							? {
									MODEL_LOCATION: downloadLocation,
								}
							: {}),
					}),
		})
		// Await this exact publication. An older render finishing or a partial file write cannot wake this request.
		if (renderType === "Avatar") {
			await submitRender(f, renderId, script)
			if (!wait) return
			const deadline = Date.now() + renderTimeout
			for (
				let delay = 100;
				Date.now() < deadline;
				delay = Math.min(delay * 2, 1000)
			) {
				const task = await renderTask(renderId)
				if (task?.status === "Completed") return
				if (!task || task.status === "Error") break
				await Bun.sleep(delay)
			}
			throw new Error("Avatar render failed or was superseded")
		}
		const waiter =
			wait &&
			waitForChange(
				path,
				renderTimeout,
				(mesh || renderType === "Model") && fileVersion
					? filename => filename === `${relativeId}-${fileVersion}`
					: renderFileMatcher(renderType, relativeId)
			)
		await Promise.all([waiter, submitRender(f, renderId, script)])
	} catch (e) {
		await failRender(renderId)
		throw e
	}

	// BatchJobEx can report a failure before Orbiter acknowledges submission.
	if (place && (await renderTask(renderId))?.status === "Error")
		throw new Error(
			"RCC failed to capture the place or the request was superseded"
		)
}

// A new publication must supersede a render of the previous file, even when that render is still active.
export function queuePlaceThumbnail(f: typeof fetch, id: number): void {
	startRender(f, "Place", id, { automatic: true }).catch(err =>
		console.error("Failed to queue place thumbnail", id, err)
	)
}

export function queueMeshThumbnail(
	f: typeof fetch,
	id: number,
	fileVersion: string
): void {
	startRender(f, "Mesh", id, { automatic: true, fileVersion }).catch(err =>
		console.error("Failed to queue mesh thumbnail", id, err)
	)
}
