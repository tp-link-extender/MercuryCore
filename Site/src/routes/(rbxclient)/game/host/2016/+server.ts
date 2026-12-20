import { studioHost } from "../../studioHost.ts"
import type { RequestEvent } from "./$types"

export const GET = (event: RequestEvent): Promise<Response> =>
	studioHost(event, "host2016")
