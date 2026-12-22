import fs from "node:fs"
import { invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { createPackageSourceFree, createUnlimitedSourceFree } from "economy/api"
import { User as EconUser, type UnlimitedSource } from "economy/types"
import types, { typeToNumber } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import {
	createPackageRecords,
	createStaffAsset,
} from "#lib/server/db/catalog.ts"
import { renderTypeOf } from "#lib/server/db/renders.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import requestRender from "#lib/server/requestRender.ts"
import {
	publishNewStagedAssets,
	type StagedAsset,
	stageAsset,
} from "#lib/server/stagedAssetFile.ts"
import {
	createVersionedUpload,
	isVersionedUploadType,
	prepareVersionedUpload,
	renderVersionedAsset,
	uploadSizeProblem,
	versionedUploadFailed,
} from "#lib/server/versionedAssetUpload.ts"
import { isXML } from "#lib/server/xml.ts"
import { encode } from "#lib/urlName.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent, type RemoteFormInvalidField } from "$app/server"

const packageChildSchema = type({
	"asset?": formFile,
	description: "string <= 1000",
	name: "3 <= string <= 50",
	type: type.enumerated(...Object.values(types)),
})

const schema = type({
	"asset?": formFile,
	"children?": packageChildSchema.array(),
	"description?": "string <= 1000",
	name: "3 <= string <= 50",
	price: "0 <= number.integer <= 999",
	type: type
		.enumerated(...Object.values(types))
		// TODO: compare with the other method in normal creation flow
		.pipe.try(t => {
			const num = typeToNumber[t]
			if (!num) throw new Error("Invalid asset type")
			return num
		})
		.configure({
			problem: "must be a valid asset type",
		}),
})

// an equipped package replaces these slots, so a package can't fight itself (hats are the exception, with 3 slots)
const slotTypes = Object.freeze([2, 8, 11, 12, 18, 25, 26, 27, 28, 29, 30, 31])
const slotLimits: Readonly<{ [_: number]: number }> = Object.freeze({
	2: 1,
	8: 3,
	11: 1,
	12: 1,
	18: 1,
	25: 1,
	26: 1,
	27: 1,
	28: 1,
	29: 1,
	30: 1,
	31: 1,
})

interface PackageChild {
	bytes: ArrayBuffer
	description: string
	id: number
	name: string
	staged?: StagedAsset
	type: number
}

// Rejections are thrown with invalid rather than returned, so the form keeps the values that were submitted. A returned issue counts as a success to the client, which resets the form
export const formData: ClientForm<typeof schema.inferIn> = form(
	schema,
	async (
		{ asset, children = [], description, name, price, type: assetType },
		issues
	) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals, 3)

		// packages are collections of assets, so they need special handling
		if (assetType === typeToNumber.Package)
			return createPackage(
				children,
				{ description, name, price },
				user,
				f,
				issues
			)

		if (!asset) invalid(issues.asset(m.catalog_upload_required()))
		const sizeProblem = uploadSizeProblem(assetType, asset.size)
		if (sizeProblem) invalid(issues.asset(sizeProblem))

		let buf: ArrayBuffer
		try {
			buf = await asset.arrayBuffer()
		} catch (error) {
			console.error(error)
			invalid(issues.asset(m.catalog_upload_failed()))
		}

		const u = new EconUser(user.id)
		if (isVersionedUploadType(assetType)) {
			const prepared = await prepareVersionedUpload(assetType, asset, buf)
			if (!prepared.ok) invalid(issues.asset(prepared.problem))
			let createdId: number | undefined
			try {
				createdId = await createVersionedUpload(
					f,
					prepared.bytes,
					async () => {
						const created = await createUnlimitedSourceFree(f, u)
						if (created.ok) return created.value.ID
					},
					{
						assetType,
						description: description && filter(description),
						name: filter(name),
						price,
						visibility: "Visible",
					}
				)
			} catch (error) {
				console.error("Staff asset upload failed", error)
			}
			if (createdId === undefined)
				invalid(issues.asset(versionedUploadFailed(assetType)))
			redirect(302, `/catalog/${createdId}`)
		}
		if (assetType === 18 && !isXML(buf))
			invalid(issues.asset("Face assets must be in XML format"))

		// The route is staff-only, so creation is free; the Economy has no permission model of its own. A failure after this point leaves the source owned by the user, with no way to refund it yet: a refund route in the Economy is the proper fix.
		const created = await createUnlimitedSourceFree(f, u)
		if (!created.ok) invalid(issues("Failed to create asset source"))

		const id = created.value.ID

		let stored = false
		try {
			stored = await createStaffAsset({
				assetType,
				description: description && filter(description),
				id,
				name: filter(name),
				price,
			})
		} catch (e) {
			console.error(e)
		}
		if (!stored) invalid(issues("Failed to create asset"))

		try {
			await Bun.write(`../data/assets/${id}`, buf)
		} catch (e) {
			console.error(e)
			invalid(issues("Failed to save the asset"))
		}

		// hats are rendered as models, clothing as clothing, and body parts as close-ups of the part, like the manual rerender button does
		const renderType = renderTypeOf(assetType, false)
		if (renderType)
			try {
				await requestRender(f, renderType, id)
			} catch (e) {
				console.error(e)
			}

		redirect(302, `/catalog/${id}`)
	}
)

async function createPackage(
	children: {
		asset?: File
		description: string
		name: string
		type: string
	}[],
	{
		description,
		name,
		price,
	}: {
		description: string | undefined
		name: string
		price: number
	},
	user: { id: string },
	f: typeof globalThis.fetch,
	issues: RemoteFormInvalidField<typeof schema.inferIn>
) {
	const fail = (msg: string): never => invalid(issues(msg))
	const filteredName = filter(name)

	// every asset in a package needs a name, description, type and file
	if (children.length < 2)
		return fail("A package must contain at least 2 assets")

	const validChildren: PackageChild[] = []
	for (const [num, child] of children.entries()) {
		if ((child.description ?? "").length > 1000)
			return fail(
				`Asset #${num + 1} description must be 1000 characters or less`
			)
		const assetType = typeToNumber[child.type]
		if (!assetType)
			return fail(`Asset #${num + 1} must have a valid asset type`)
		// a child would need its own contents to open as a real package
		if (assetType === typeToNumber.Package)
			return fail(`Asset #${num + 1} can't be a package`)

		const file = child.asset
		if (!file || file.size === 0)
			return fail(`Asset #${num + 1} must have an upload`)
		const sizeProblem = uploadSizeProblem(assetType, file.size)
		if (sizeProblem) invalid(issues.children[num].asset(sizeProblem))

		let buf: ArrayBuffer
		try {
			buf = await file.arrayBuffer()
		} catch (error) {
			console.error(error)
			invalid(issues.children[num].asset(m.catalog_upload_failed()))
		}
		if (isVersionedUploadType(assetType)) {
			const prepared = await prepareVersionedUpload(assetType, file, buf)
			if (!prepared.ok)
				invalid(issues.children[num].asset(prepared.problem))
			buf = prepared.bytes
		}
		if (assetType === 18 && !isXML(buf))
			return fail("Face assets must be in XML format")

		validChildren.push({
			bytes: buf,
			description: filter(child.description || ""),
			id: 0, // assigned below, from the Economy service
			name: filter(child.name),
			type: assetType,
		})
	}

	// enforce the same slot rules that equipping a package will
	for (const slotType of slotTypes) {
		if (!validChildren.some(c => c.type === slotType)) continue
		const count = validChildren.filter(c => c.type === slotType).length
		if (count > slotLimits[slotType])
			return fail(
				`A package can only contain ${slotLimits[slotType]} ${
					types[slotType].toLowerCase() +
					(slotLimits[slotType] > 1 ? "s" : "")
				}`
			)
	}

	try {
		for (const [num, child] of validChildren.entries())
			try {
				child.staged = await stageAsset(child.bytes)
			} catch (error) {
				console.error("Failed to stage package asset", error)
				invalid(
					issues.children[num].asset(
						isVersionedUploadType(child.type)
							? versionedUploadFailed(child.type)
							: m.catalog_upload_failed()
					)
				)
			}
		return await publishPackage(
			validChildren,
			{ description, filteredName, price },
			user,
			f,
			fail
		)
	} finally {
		for (const child of validChildren) await child.staged?.dispose()
	}
}

async function publishPackage(
	validChildren: PackageChild[],
	{
		description,
		filteredName,
		price,
	}: { description?: string; filteredName: string; price: number },
	user: { id: string },
	f: typeof globalThis.fetch,
	fail: (message: string) => never
): Promise<never> {
	if (!fs.existsSync("../data/assets")) fs.mkdirSync("../data/assets")
	if (!fs.existsSync("../data/thumbnails")) fs.mkdirSync("../data/thumbnails")

	// Asset ids come from the Economy service, so a package's contents are owned there and can only ever be sold as part of the bundle. Every child needs its own unlimited source, and the package needs a package source holding all of them.
	// The route is staff-only, so creation is free; the Economy has no permission model of its own. A failure after this point leaves the sources owned by the user, with no way to refund them yet: a refund route in the Economy is the proper fix.
	const u = new EconUser(user.id)
	const comps: UnlimitedSource[] = []
	for (const [num, child] of validChildren.entries()) {
		const created = await createUnlimitedSourceFree(f, u)
		if (!created.ok)
			return fail(`Failed to create a source for asset #${num + 1}`)

		comps.push(created.value)
		child.id = created.value.ID
	}

	const createdPackage = await createPackageSourceFree(f, u, comps)
	if (!createdPackage.ok)
		return fail("Failed to create a source for the package")

	const id = createdPackage.value.ID

	const stagedChildren = validChildren.map(child => {
		if (!child.staged) throw new Error("Package child was not staged")
		return { id: child.id, staged: child.staged }
	})

	let stored = false
	try {
		stored = await publishNewStagedAssets(stagedChildren, () =>
			createPackageRecords({
				childRows: validChildren.map(c => ({
					description: [{ text: c.description }],
					...(isVersionedUploadType(c.type)
						? { fileVersion: c.staged?.version }
						: {}),
					forSale: false, // package items are offsale by default
					id: c.id,
					name: c.name,
					price: 0,
					type: c.type,
					visibility: "Visible", // created by catalog managers, immediately visible
				})),
				description: description && filter(description),
				id,
				name: filteredName,
				price,
			})
		)
	} catch (error) {
		console.error("Failed to publish package", error)
	}
	if (!stored) return fail("Failed to create the package")

	for (const child of validChildren)
		if (isVersionedUploadType(child.type) && child.staged)
			await renderVersionedAsset(
				f,
				child.type,
				child.id,
				child.staged.version,
				"Visible"
			)

	// The package gets a combined render, equipping its children via api/render/package.
	try {
		await requestRender(f, "Package", id)
	} catch (e) {
		console.error(e)
	}

	redirect(302, `/catalog/${id}/${encode(filteredName)}`)
}
