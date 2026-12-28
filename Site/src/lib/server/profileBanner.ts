import { rm } from "node:fs/promises"
import { type } from "arktype"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import pendingQuery from "./db/banners/pendingProfiles.surql"
import reviewQuery from "./db/banners/reviewProfile.surql"
import selectQuery from "./db/banners/selectProfile.surql"
import submitQuery from "./db/banners/submitProfile.surql"
import { dbQuery, dbQueryOne, txValue } from "./db/query.ts"
import { Record } from "./surreal.ts"

export interface PendingBanner {
	id: string
	uploader?: string
	version: string
}

interface Versions {
	pendingBanner?: string
	profileBanner?: string
}

const uuid = type("string.uuid")
const path = (version: string): string =>
	`../data/thumbnails/banner-${version}.webp`

async function discard(version?: string): Promise<void> {
	if (version && uuid.allows(version))
		await rm(path(version), { force: true }).catch(err =>
			console.error("Could not remove profile banner", version, err)
		)
}

export async function submitBanner(
	uploader: SessionUser,
	layout: string,
	bytes: Uint8Array
): Promise<void> {
	const autoApprove = autoApproveAssets(uploader.permissionLevel)
	const version = crypto.randomUUID()
	let old: Versions | undefined
	try {
		if ((await Bun.write(path(version), bytes)) !== bytes.length)
			throw new Error("Incomplete banner")
		old = await dbQueryOne<Versions>(submitQuery, {
			autoApprove,
			layout,
			user: Record("user", uploader.id),
			version,
		})
		if (!old) throw new Error("Missing banner owner")
	} catch (err) {
		await discard(version)
		throw err
	}
	await discard(old.pendingBanner)
	if (autoApprove) await discard(old.profileBanner)
}

export async function selectBanner(
	id: string,
	layout: string,
	place?: number
): Promise<boolean> {
	const old = await dbQueryOne<Versions>(selectQuery, {
		layout,
		place: place ? Record("place", place) : undefined,
		user: Record("user", id),
	})
	if (!old) return false
	await Promise.all([discard(old.profileBanner), discard(old.pendingBanner)])
	return true
}

export async function bannerFile(
	id: string,
	version: string,
	pending: boolean
): Promise<Bun.BunFile | undefined> {
	if (!uuid.allows(version)) return
	const match = await dbQueryOne(
		pending
			? "SELECT id FROM $user WHERE pendingBanner = $version"
			: "SELECT id FROM $user WHERE profileBanner = $version AND fn::userVisible(id, true)",
		{ user: Record("user", id), version }
	)
	if (!match) return
	const file = Bun.file(path(version))
	if (await file.exists()) return file
}

export async function pendingBanners(
	page: number,
	limit: number
): Promise<{ total: number; banners: PendingBanner[] }> {
	const [total, banners] = await dbQuery<[number, PendingBanner[]]>(
		pendingQuery,
		{ limit, offset: (page - 1) * limit }
	)
	return { banners, total }
}

export async function reviewBanner(
	id: string,
	version: string,
	approve: boolean,
	reviewer: string
): Promise<boolean> {
	if (approve && !(await bannerFile(id, version, true))) return false
	const result = txValue(
		await dbQuery<{ reviewed: boolean; previous?: string }[]>(reviewQuery, {
			approve,
			note: `${approve ? "Approve" : "Deny"} profile banner ${version} for user ${id}`,
			reviewer: Record("user", reviewer),
			user: Record("user", id),
			version,
		})
	)
	if (!result?.reviewed) return false
	await discard(approve ? result.previous : version)
	return true
}
