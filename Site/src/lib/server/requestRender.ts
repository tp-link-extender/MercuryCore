import fs from "node:fs"
import config from "#lib/server/config.ts"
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
import { renderFileMatcher } from "./renderFileMatch.ts"

export type { RenderType, Status } from "#lib/server/db/renders.ts"

// How long a caller waits for a render to finish
const renderTimeout = 60_000

/**
 * Requests a render from the Orbiter
 * @param renderType The type of render to request: "Clothing", "Avatar", "Place", "Model", "Mesh", "Package", "Torso", "LeftArm", "RightArm", "LeftLeg", or "RightLeg".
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
	const status = await activeRenderStatus(relativeId, renderType)
	if (status && status !== "Error") return
	await startRender(f, renderType, relativeId, { relativeName, wait })
}

async function startRender(
	f: typeof fetch,
	renderType: RenderType,
	relativeId: string | number,
	{
		relativeName = relativeId,
		wait = false,
		automatic = false,
	}: {
		relativeName?: string | number
		wait?: boolean
		automatic?: boolean
	}
): Promise<void> {
	const place = renderType === "Place"
	const downloadTicket = place ? crypto.randomUUID() : undefined
	const renderId = await createRender(
		relativeId,
		renderType,
		downloadTicket,
		automatic
	)
	if (!renderId) return

	// The Orbiter's loopback callback, which RCC posts render progress to (see the Orbiter contract)
	const pingUrl = `http://127.0.0.1:64990/ping/${renderId}`

	try {
		const scriptFile = Bun.file(
			`../data/server/render/render${renderType}.lua`
		)
		if (!(await scriptFile.exists()))
			throw new Error(`Script file for ${renderType} does not exist`)
		const scriptText = await scriptFile.text()
		const path =
			renderType === "Avatar" ? "../data/avatars" : "../data/thumbnails"
		fs.mkdirSync(path, { recursive: true })

		const script = buildLoadscript(scriptText, {
			BASE_URL: config.Domain,
			PING_URL: pingUrl,
			...(place
				? {
						ASSET_ID: Number(relativeId),
						MAP_LOCATION: `https://${config.Domain}/asset/?id=${relativeId}&render=${renderId}&downloadTicket=${downloadTicket}`,
					}
				: {
						ASSET_ID: relativeName.toString(),
						RENDER_TYPE: renderType,
					}),
		})
		const waiter =
			wait &&
			waitForChange(
				path,
				renderTimeout,
				renderFileMatcher(renderType, relativeId)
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
