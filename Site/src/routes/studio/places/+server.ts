import type { RequestEvent } from "./$types"
import { gallery } from "./gallery.ts"

export const GET = (event: RequestEvent): Promise<Response> =>
	gallery(event, "develop")
