// A per-account test must never enable R15 for the entire universe.
export const GET = (): Response =>
	Response.json(
		{ r15Morphing: false },
		{ headers: { "Cache-Control": "no-store" } }
	)
