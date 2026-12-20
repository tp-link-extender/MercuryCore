import { error, type RequestEvent } from "@sveltejs/kit"
import config from "#lib/server/config.ts"
import { SignScript } from "#lib/server/sign.ts"
import { buildStudioHost } from "#lib/server/studioTest.ts"

export async function studioHost(
	{ url }: Pick<RequestEvent, "url">,
	template: "host" | "host2016"
): Promise<Response> {
	if (url.searchParams.has("ticket") || url.searchParams.has("autopilot"))
		error(400, "Published places require the Orbiter")

	const script = await buildStudioHost(template, config.Domain)
	return new Response(await SignScript(script), {
		headers: {
			"Cache-Control": "no-store",
			"Content-Type": "text/plain; charset=utf-8",
			"X-Content-Type-Options": "nosniff",
		},
	})
}
