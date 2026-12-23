import { modelGallery } from "../gallery.server.ts"
import type { RequestEvent } from "./$types"

export const GET = (event: RequestEvent): Promise<Response> =>
	modelGallery(event, true)
