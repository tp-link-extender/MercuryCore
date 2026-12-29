import { buildNamedLoadscript } from "./loadscriptFile.ts"
import type { Host2016Values } from "./loadscripts.gen.ts"

/** Studio's Start Server and Start Client use a local session without a published place. */
export const studioTest = Object.freeze({
	address: "localhost",
	placeId: 0,
	port: 53640,
	userId: 0,
	username: "Player1",
})

export const studioHostValues = (domain: string): Host2016Values => ({
	BASE_URL: domain,
	MAP_LOCATION: "",
	PLACE_ID: studioTest.placeId,
	SERVER_PORT: studioTest.port,
	SERVER_TICKET: "",
})

export function buildStudioHost(
	template: "host" | "host2016",
	domain: string
): Promise<string> {
	const values = studioHostValues(domain)
	return template === "host2016"
		? buildNamedLoadscript("host2016", values)
		: buildNamedLoadscript("host", {
				...values,
				PERSISTENCE_URL: "",
				SERVER_PRESENCE_URL: "",
			})
}
