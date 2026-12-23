import { error } from "@sveltejs/kit"
import { readPlaceFileFormat } from "#lib/server/placeFile.ts"
import { ownedPlace } from "../ownedPlace.ts"
import type { RequestEvent } from "./$types"

export async function GET(event: RequestEvent): Promise<Response> {
	const { id, name } = await ownedPlace(event)
	const file = Bun.file(`../data/places/${id}`)
	if (!(await file.exists())) error(404, "Place file not found")
	if (!(await readPlaceFileFormat(file))) error(422, "Invalid place file")
	// CEF supplies the suggested filename to Studio 2013. Studio 2016 reads the title header.
	const title = encodeURIComponent(name)
	const filename = title.replaceAll(
		/['()*]/g,
		c => `%${c.codePointAt(0)?.toString(16).toUpperCase()}`
	)
	return new Response(file, {
		headers: {
			"cache-control": "private, no-store, no-transform",
			"content-disposition": `attachment; filename="${id}.rbxl"; filename*=UTF-8''${filename}.rbxl`,
			"content-length": String(file.size),
			"content-type": "application/octet-stream",
			"x-studio-place-name": title,
		},
	})
}
