import { loadFlags } from "#lib/server/fflags.ts"

export const GET = async () => Response.json(await loadFlags())
