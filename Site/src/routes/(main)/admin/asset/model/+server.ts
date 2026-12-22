import { error } from "@sveltejs/kit"
import { assetRegex } from "#lib/paramTests.ts"
import { authorise } from "#lib/server/auth.ts"
import { readModelFile } from "#lib/server/modelDelivery.ts"
import { readPlaceFileFormat } from "#lib/server/placeFile.ts"
import type { RequestEvent } from "./$types"

export async function GET({ locals, url }: RequestEvent): Promise<Response> {
	await authorise(locals, 3)
	const requestedId = url.searchParams.get("id") ?? ""
	const version = url.searchParams.get("version") ?? ""
	if (
		!assetRegex.test(requestedId) ||
		!/^(?:[a-f0-9]{64}|legacy)$/.test(version)
	)
		error(404, "Not Found")
	const id = Number(requestedId)
	const bytes = await readModelFile(id, "Pending", version)
	if (!bytes) error(404, "Not Found")
	const extension =
		(await readPlaceFileFormat(new Blob([bytes]))) === "xml"
			? "rbxmx"
			: "rbxm"
	return new Response(bytes, {
		headers: {
			"Cache-Control": "private, no-store",
			"Content-Disposition": `attachment; filename="model-${id}.${extension}"`,
			"Content-Type": "application/octet-stream",
			"X-Content-Type-Options": "nosniff",
		},
	})
}
