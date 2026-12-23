import { gallery } from "../../places/gallery.ts"
import type { RequestEvent } from "./$types"

export const GET = (event: RequestEvent): Promise<Response> =>
	gallery(event, "create")
