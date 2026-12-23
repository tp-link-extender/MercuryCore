import type { RequestEvent } from "./$types"
import { modelGallery } from "./gallery.server.ts"

export const GET = (event: RequestEvent): Promise<Response> =>
	modelGallery(event, false)
