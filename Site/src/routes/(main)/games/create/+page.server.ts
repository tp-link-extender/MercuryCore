import { prices } from "economy/api"
import { authorise } from "#lib/server/auth.ts"
import { placeAvailability } from "#lib/server/placeLimit.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({
	fetch: f,
	locals,
}: PageServerLoadEvent): Promise<{ creationIssue?: string; price?: bigint }> {
	const { user } = await authorise(locals)
	const [{ issue }, fees] = await Promise.all([
		placeAvailability(f, user),
		prices(f),
	])
	return {
		creationIssue: issue,
		price: fees.ok ? fees.value.placePrice : undefined,
	}
}
