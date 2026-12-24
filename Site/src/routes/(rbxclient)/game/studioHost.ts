import { error, type RequestEvent } from "@sveltejs/kit"
import config from "#lib/server/config.ts"
import { signedScriptResponse } from "#lib/server/sign.ts"
import { buildStudioHost } from "#lib/server/studioTest.ts"

export async function studioHost(
	{ url }: Pick<RequestEvent, "url">,
	template: "host" | "host2016"
): Promise<Response> {
	if (url.searchParams.has("ticket") || url.searchParams.has("autopilot"))
		error(400, "Published places require the Orbiter")

	return signedScriptResponse(await buildStudioHost(template, config.Domain))
}
