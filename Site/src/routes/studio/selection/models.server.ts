import { createHash } from "node:crypto"
import { parseAssetPrice } from "#lib/assetPrice.ts"
import type { AssetRow } from "#lib/server/db/catalog.ts"
import { assetNameTest } from "#lib/typeTests.ts"

export const revision = (userId: string, asset: AssetRow): string =>
	createHash("sha256")
		.update(
			JSON.stringify([
				userId,
				asset.id,
				asset.fileVersion,
				asset.visibility,
				asset.name,
			])
		)
		.digest("hex")

interface Attempt {
	hash: string
	pending?: Promise<Publication>
	sourceId?: number
	started: number
}

interface Publication {
	id: number
	visibility: string
}

interface Creation {
	attempt?: Attempt
	expires: number
	price: string
	user: string
}

const forms = new Map<string, Creation>()

export function issueForm(
	user: string,
	price: string,
	now = Date.now()
): string | undefined {
	const outstanding: string[] = []
	for (const [key, form] of forms)
		if (!form.attempt?.pending && form.expires <= now) forms.delete(key)
		else if (form.user === user) outstanding.push(key)
	// Only retire abandoned dialogs. An interrupted upload may already own an Economy source.
	if (outstanding.length >= 8) {
		const abandoned = outstanding.find(key => !forms.get(key)?.attempt)
		if (!abandoned) return
		forms.delete(abandoned)
	}
	if (forms.size >= 4096) return
	const id = crypto.randomUUID()
	forms.set(id, { expires: now + 30 * 60_000, price, user })
	return id
}

// Bind the first submission before yielding. Concurrent copies wait for the same result.
export function submitForm(
	id: string,
	user: string,
	price: string,
	hash: string,
	checkLimit: () => void,
	publish: (attempt: Attempt) => Promise<Publication>,
	now = Date.now()
): Promise<Publication> | undefined {
	const form = forms.get(id)
	if (
		!form ||
		form.user !== user ||
		form.price !== price ||
		form.expires <= now
	)
		return
	if (!form.attempt) {
		checkLimit()
		form.attempt = { hash, started: now }
	}
	const { attempt } = form
	if (attempt.hash !== hash) return
	attempt.pending ??= Promise.resolve()
		.then(() => publish(attempt))
		.then(result => {
			forms.delete(id)
			return result
		})
		.finally(() => {
			attempt.pending = undefined
		})
	return attempt.pending
}

interface ModelDetails {
	description: string
	forSale: boolean
	name: string
	price: number
}

export function modelDetails(
	fields: URLSearchParams
): ModelDetails | undefined {
	const name = fields.get("name")?.trim() ?? ""
	const description = fields.get("description")?.trim() ?? ""
	const price = parseAssetPrice(fields.get("salePrice"))
	const saleFlags = fields.getAll("forSale")
	// The hidden false value is followed by true when the checkbox is checked. Older forms omit both.
	const forSale = saleFlags.at(-1) ?? "true"
	if (
		!assetNameTest.allows(name) ||
		description.length > 1000 ||
		price === undefined ||
		(forSale !== "true" && forSale !== "false") ||
		(saleFlags.length > 1 &&
			(saleFlags.length !== 2 ||
				saleFlags[0] !== "false" ||
				forSale !== "true"))
	)
		return
	return {
		description,
		forSale: forSale === "true",
		name,
		price,
	}
}

export function modelPublicationHash(
	version: "2013" | "2016",
	details: ModelDetails,
	bytes: ArrayBuffer
): string {
	const metadata: (string | number | boolean)[] = [
		version,
		details.name,
		details.description,
		details.price,
	]
	// Keep the original hash for on-sale assets so previous publications can be replayed.
	if (!details.forSale) metadata.push(false)
	return createHash("sha256")
		.update(JSON.stringify(metadata))
		.update(new Uint8Array(bytes))
		.digest("hex")
}
