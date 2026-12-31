import { editLimited, type Outcome } from "economy/api"
import { LimitedSource } from "economy/types"
import {
	cancelSale,
	type PendingSale,
	updateAsset,
} from "#lib/server/db/catalog.ts"
import { Record } from "#lib/server/surreal.ts"

// Only an authorised owner or administrator can stage a combined change. A retry uses
// the original edit ID, even after a Site restart or a lost reply from Economy.
export async function finishLimitedEdit(
	f: typeof fetch,
	id: number,
	edit: PendingSale
): Promise<Outcome> {
	const { deadline, description, editId, enabled, name, price, revision } =
		edit
	const outcome = await editLimited(
		f,
		new LimitedSource(id),
		0,
		enabled,
		deadline,
		revision,
		!enabled,
		editId
	)
	if (outcome === "unknown") return outcome
	if (outcome === "rejected") {
		await cancelSale(id, editId)
		return outcome
	}
	const result = await updateAsset({
		asset: Record("asset", id),
		description,
		editId,
		forSale: null,
		name,
		price,
		review: false,
	})
	return result === "conflict" ? "unknown" : "done"
}
