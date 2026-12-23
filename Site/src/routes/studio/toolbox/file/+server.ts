import { error } from "@sveltejs/kit"
import { instanceResponse, takeDownload } from "../downloads.server.ts"
import type { RequestEvent } from "./$types"

export function GET({ url, request }: RequestEvent): Response {
	if (request.method !== "GET") error(405)
	const file = takeDownload(url.searchParams.get("downloadTicket") ?? "")
	if (!file) error(404)
	return instanceResponse(file)
}
