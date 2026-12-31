import { error } from "@sveltejs/kit"
import { allowedTypes, packageLoadout } from "#lib/character.ts"
import { m } from "#lib/paraglide/messages.js"
import { previewItems } from "#lib/previewItems.ts"
import { authorise } from "#lib/server/auth.ts"
import { previewFile } from "#lib/server/catalogPreview.ts"
import config from "#lib/server/config.ts"
import { assetFind } from "#lib/server/db/catalog.ts"
import {
	type PreviewAppearance,
	previewAppearanceOf,
} from "#lib/server/db/character.ts"
import { packageItems } from "#lib/server/packageItems.ts"
import { ratelimitKey, tooManyRequestsMessage } from "#lib/server/ratelimit.ts"
import { hashToken } from "#lib/server/token.ts"
import type { RequestEvent } from "./$types"

async function currentAppearance(
	id: string
): Promise<PreviewAppearance & { version: string }> {
	const appearance = await previewAppearanceOf(id)
	if (!appearance) error(404, m.asset_preview_failed())
	const version = hashToken(
		JSON.stringify([
			id,
			appearance.bodyColours,
			appearance.worn.map(item => [
				item.id,
				item.type,
				item.fileVersion,
				item.reviewToken,
			]),
		])
	)
	return { ...appearance, version }
}

// A returning tab only needs to know if the cached outfit still matches.
export async function HEAD({ locals }: RequestEvent): Promise<Response> {
	const { user } = await authorise(locals)
	if (ratelimitKey("previewVersion", user.id, 60, 45)) error(429)
	const { version } = await currentAppearance(user.id)
	return new Response(null, {
		headers: {
			"Cache-Control": "private, no-store",
			"X-Appearance-Version": version,
		},
	})
}

export async function POST({
	locals,
	request,
	url,
	params,
	fetch: f,
}: RequestEvent): Promise<Response> {
	const { user } = await authorise(locals)
	const mode = url.searchParams.get("mode")
	const model = request.headers.get("accept") === "model/gltf-binary"
	if (request.headers.get("origin") !== url.origin) error(403)
	if (mode !== "item" && mode !== "worn" && mode !== "solo") error(400)
	if (ratelimitKey("catalogPreview", user.id, 60, 45))
		error(429, tooManyRequestsMessage())

	const id = Number(params.id)
	const asset = await assetFind(id)
	if (asset?.visibility !== "Visible" || !allowedTypes.includes(asset.type))
		error(404, m.asset_not_found())

	const tryOn = mode !== "item"
	const standalone = !tryOn && (asset.type === 8 || asset.type === 19)
	let incoming: PreviewAppearance["worn"] = [{ ...asset, id }]
	if (asset.type === 32) {
		const loadout = packageLoadout(await packageItems(f, id))
		if (!loadout.valid) error(400, m.asset_cannot_equip())
		incoming = loadout.parts
	}

	const appearance = tryOn ? await currentAppearance(user.id) : undefined
	const items = previewItems(
		appearance?.worn ?? [],
		incoming,
		mode === "solo"
	)
	const query = new URLSearchParams()
	if (tryOn) query.set("username", user.username)
	for (const item of items) query.append("id", String(item.id))
	const location = standalone
		? `https://${config.Domain}/asset?id=${id}`
		: `http://${config.DomainInsecure}/api/render/characterasset?${query}`
	const key = hashToken(
		JSON.stringify([
			id,
			asset.reviewToken,
			location,
			appearance?.bodyColours,
			items.map(item => [item.id, item.fileVersion, item.reviewToken]),
		])
	)
	const response = await previewFile(
		f,
		user.id,
		id,
		key,
		location,
		standalone,
		model
	)
	// A queued render can outlive an approval or a reupload.
	const current = await assetFind(id)
	if (
		current?.visibility !== "Visible" ||
		current.fileVersion !== asset.fileVersion ||
		current.reviewToken !== asset.reviewToken
	)
		error(404, m.asset_not_found())
	if (appearance)
		response.headers.set("X-Appearance-Version", appearance.version)
	return response
}
