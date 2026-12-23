import { error } from "@sveltejs/kit"
import { modelGallery } from "../../gallery.server.ts"
import type { RequestEvent } from "./$types"

export function GET(event: RequestEvent): Promise<Response> {
	if (!/^[1-9]\d{0,5}$/.test(event.params.page)) error(404)
	return modelGallery(event, false)
}
