import { error } from "@sveltejs/kit"
import { instanceResponse, takeDownload } from "../downloads.server.ts"
import { legacyModel } from "../legacyModel.server.ts"
import type { RequestEvent } from "./$types"

export function GET({ url, request }: RequestEvent): Response {
	if (request.method !== "GET") error(405)
	const file = takeDownload(url.searchParams.get("downloadTicket") ?? "")
	if (!file) error(404)
	if (file.scripts && url.searchParams.get("scripts") === "enable")
		return instanceResponse(legacyModel(file.data, true).data)
	return instanceResponse(file.data)
}
