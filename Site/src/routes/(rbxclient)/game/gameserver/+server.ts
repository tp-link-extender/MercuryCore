import config from "#lib/server/config.ts"
import { buildNamedLoadscript } from "#lib/server/loadscriptFile.ts"
import { SignScript } from "#lib/server/sign.ts"

const port = 53640

export async function GET() {
	const script = await buildNamedLoadscript("host", {
		BASE_URL: config.Domain,
		MAP_LOCATION: "",
		PLACE_ID: 0, // the legacy Studio Start Server route has no place context, so it skips join verification
		SERVER_PORT: port,
		SERVER_PRESENCE_URL: "",
		SERVER_TICKET: "",
	})

	return new Response(await SignScript(script))
}
