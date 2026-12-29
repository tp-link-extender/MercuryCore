import type { RequestEvent } from "./$types"

// Studio 2013 repeats this capability check when a place script opens the
// global store. Access to the data itself still requires a live Orbiter job.
export function GET({ url }: RequestEvent): Response {
	const place = Number(url.searchParams.get("placeId"))
	return Response.json(
		{
			HttpAccessAllowed: false,
			PersistenceAccessAllowed:
				Number.isSafeInteger(place) && place > 0 && place <= 2147483647,
		},
		{ headers: { "Cache-Control": "no-store" } }
	)
}
