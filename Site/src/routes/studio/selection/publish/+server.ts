import { createHash } from "node:crypto"
import { error } from "@sveltejs/kit"
import { createModelSource } from "economy/api"
import { User } from "economy/types"
import { modelUploadMaxBytes } from "#lib/modelUpload.ts"
import { assetRegex } from "#lib/paramTests.ts"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import { assetCheckOf, modelPublication } from "#lib/server/db/catalog.ts"
import { assetOwner } from "#lib/server/economy.ts"
import filter from "#lib/server/filter.ts"
import { numericUserId } from "#lib/server/numericUserId.ts"
import { packageItemIds } from "#lib/server/packageItems.ts"
import { ratelimited, ratelimitKey } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import {
	createVersionedUpload,
	replaceVersionedUpload,
} from "#lib/server/versionedAssetUpload.ts"
import { canCreateAssetType } from "../../../(main)/develop/create/assetTypes.ts"
import { studioVersion } from "../../publish/upload.ts"
import { validSelection } from "../../toolbox/legacyModel.server.ts"
import { modelDetails, revision, submitForm } from "../models.server.ts"
import type { RequestEvent } from "./$types"

export async function POST({
	request,
	url,
	locals,
	fetch: f,
	getClientAddress,
}: RequestEvent): Promise<Response> {
	const { user, session, moderated } = locals
	if (
		!user ||
		!session ||
		moderated ||
		request.headers.get("origin") !== url.origin
	)
		error(403)
	if (
		request.headers.get("content-type")?.split(";")[0] !==
		"multipart/form-data"
	)
		error(415)
	const version = studioVersion(request)
	const length = Number(request.headers.get("content-length"))
	if (!Number.isSafeInteger(length) || length <= 0) error(400)
	if (length > modelUploadMaxBytes + 16384) error(413)
	if (
		ratelimitKey("selectionUpload", user.id, 60, 12) ||
		ratelimited("selectionUploadIp", getClientAddress, 60, 40)
	)
		error(429)
	const form = await request.formData().catch(() => error(400))
	const file = form.get("file")
	const settings = form.get("settings")
	if (
		!(file instanceof File) ||
		typeof settings !== "string" ||
		settings.length > 16384 ||
		form.getAll("file").length !== 1 ||
		form.getAll("settings").length !== 1
	)
		error(400)
	if (file.size > modelUploadMaxBytes) error(413)
	const fields = new URLSearchParams(settings)
	if (fields.get("account") !== String(numericUserId(user.id))) error(403)
	const target = fields.get("id")
	const checkLimit = (): void => {
		if (
			user.permissionLevel < 3 &&
			ratelimited(
				target === null ? "assetCreation" : "assetReupload",
				getClientAddress,
				30
			)
		)
			error(429)
	}
	if (target !== null) checkLimit()
	const bytes = await file.arrayBuffer()
	if (!validSelection(bytes, version)) error(422)
	const visibility = autoApproveAssets(user.permissionLevel)
		? "Visible"
		: "Pending"
	const published = (id: number, state: string): Response =>
		new Response(`${id}:${state}`, {
			headers: { "cache-control": "private, no-store" },
			status: target === null ? 201 : 200,
		})
	if (target !== null) {
		if (!assetRegex.test(target)) error(400)
		const id = Number(target)
		const asset = await assetCheckOf(id)
		if (
			asset?.type !== 10 ||
			!["Pending", "Visible"].includes(asset.visibility) ||
			(await packageItemIds(f)).includes(id)
		)
			error(404)
		const owner = await assetOwner(f, id, 10)
		if (!owner.ok) error(503)
		if (owner.value?.id !== user.id) error(403)
		if (revision(user.id, { ...asset, id }) !== fields.get("revision"))
			error(409)
		const replaced = await replaceVersionedUpload(
			f,
			id,
			asset,
			10,
			bytes,
			{
				asset: Record("asset", id),
				note: `Reupload asset ${asset.name} (id ${id})`,
				user: Record("user", user.id),
			},
			visibility
		)
		if (!replaced) error(409)
		return published(id, visibility)
	}
	if (!canCreateAssetType("Model", user.permissionLevel)) error(403)
	const details = modelDetails(fields)
	if (!details) error(400)
	const publicationId = fields.get("publicationId") ?? ""
	if (
		fields.get("price") !== "0" ||
		!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(publicationId)
	)
		error(409)
	const publicationKey = `${user.id}:${publicationId}`
	const publicationHash = createHash("sha256")
		.update(
			JSON.stringify([
				version,
				details.name,
				details.description,
				details.price,
			])
		)
		.update(new Uint8Array(bytes))
		.digest("hex")
	const previous = async (): ReturnType<typeof modelPublication> => {
		const model = await modelPublication(publicationKey)
		if (
			model &&
			(model.publicationHash !== publicationHash ||
				!["Visible", "Pending"].includes(model.visibility))
		)
			error(409)
		return model
	}
	const pending = submitForm(
		publicationId,
		user.id,
		"0",
		publicationHash,
		checkLimit,
		async attempt => {
			if (attempt.sourceId !== undefined) {
				const existing = await previous()
				if (existing) return existing
			}
			const id = await createVersionedUpload(
				f,
				bytes,
				async () => {
					if (attempt.sourceId !== undefined) return attempt.sourceId
					const source = await createModelSource(
						f,
						new User(user.id),
						attempt.started,
						publicationId
					)
					if (source.ok) attempt.sourceId = source.value.ID
					return attempt.sourceId
				},
				{
					assetType: 10,
					description:
						details.description && filter(details.description),
					name: filter(details.name),
					price: details.price,
					publication: { publicationHash, publicationKey },
					visibility,
				}
			)
			if (id === undefined) error(503)
			return { id, visibility }
		}
	)
	// Completed submissions can be replayed even after a Site restart.
	const model = await (pending ?? previous())
	if (!model) error(409)
	return published(model.id, model.visibility)
}
