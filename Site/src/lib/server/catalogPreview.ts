import { rm } from "node:fs/promises"
import { error, isHttpError } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { idRegex } from "#lib/paramTests.ts"
import { avatarModel } from "./avatarModel.ts"
import config from "./config.ts"
import { completeRender, createRender, failRender } from "./db/renders.ts"
import { buildLoadscript } from "./loadscript.ts"
import { submitRender } from "./orbiter.ts"
import { validateThumbnail } from "./placeThumbnail.ts"
import { PreviewCache, previewDirectory } from "./previewCache.ts"
import { ratelimitKey, tooManyRequestsMessage } from "./ratelimit.ts"
import script from "./renderAvatar.lua?raw"
import type { RenderUpdate } from "./renderUpdate.ts"
import { waitForRender } from "./waitForRender.ts"

const previews = new PreviewCache()

function previewPath(task: string): string {
	if (!idRegex.test(task)) throw new Error("Invalid preview ID")
	return `${previewDirectory}/${task}`
}

// Write only to temporary task files. A preview must never publish a thumbnail or update an avatar.
export async function savePreview(
	task: string,
	{ body, scene }: RenderUpdate
): Promise<void> {
	if (!body) throw new Error("Missing preview image")
	await validateThumbnail(body, 420, 420, "preview")
	const path = previewPath(task)
	await Bun.write(`${path}.png`, body, { createPath: true })
	if (scene) await Bun.write(`${path}.scene`, scene)
	await completeRender(task)
}

// Keep the original export until the first 3D request. Conversion never delays a 2D response.
async function convertPreview(path: string): Promise<void> {
	const source = `${path}.scene`
	const model = await avatarModel(await Bun.file(source).bytes())
	await Bun.write(`${path}.glb`, model)
	rm(source, { force: true }).catch(err =>
		console.error("Preview cleanup failed", err)
	)
}

async function render(
	f: typeof fetch,
	id: number,
	location: string,
	standalone: boolean
): Promise<string> {
	const task = await createRender(id, "Preview")
	if (!task) throw new Error("Could not create preview")
	try {
		const source = buildLoadscript(script, {
			ASSET_ID: location,
			BASE_URL: config.DomainInsecure,
			PING_URL: `http://127.0.0.1:64990/ping/${task}`,
			RENDER_TYPE: standalone ? "Item" : "Preview",
		})
		await submitRender(f, task, source)
		await waitForRender(task)
		return previewPath(task)
	} catch (err) {
		await failRender(task)
		throw err
	}
}

export async function previewFile(
	f: typeof fetch,
	account: string,
	id: number,
	key: string,
	location: string,
	standalone: boolean,
	model: boolean
): Promise<Response> {
	const preview = await previews
		.get(key, () => {
			if (ratelimitKey("catalogRender", account, 60, 12))
				error(429, tooManyRequestsMessage())
			return render(f, id, location, standalone)
		})
		.catch(err => {
			if (isHttpError(err)) throw err
			console.error("Catalog preview failed", err)
			error(503, m.asset_preview_failed())
		})
	if (!preview) error(429, tooManyRequestsMessage())
	if (model) {
		preview.model ??= convertPreview(preview.path)
		try {
			await preview.model
		} catch (err) {
			previews.forget(key, preview)
			console.error("Preview conversion failed", err)
			error(503, m.asset_preview_failed())
		}
	}
	const file = Bun.file(`${preview.path}.${model ? "glb" : "png"}`)
	if (!(await file.exists())) {
		previews.forget(key, preview)
		error(404, m.asset_preview_failed())
	}
	return new Response(file, {
		headers: {
			"Cache-Control": "private, no-store",
			"Content-Type": model ? "model/gltf-binary" : "image/png",
			"X-Content-Type-Options": "nosniff",
		},
	})
}
