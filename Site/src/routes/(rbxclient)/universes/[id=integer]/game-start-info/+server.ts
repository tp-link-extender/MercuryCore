export const GET = (): Response =>
	Response.json(
		{ r15Morphing: false },
		{ headers: { "Cache-Control": "no-store" } }
	)
