// Only the Orbiter can renew play sessions.
export const GET = (): Response => new Response(null, { status: 410 })
