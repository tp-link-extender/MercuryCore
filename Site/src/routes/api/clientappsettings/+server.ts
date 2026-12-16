import { readFlags, settingsPath } from "#lib/server/fflags.ts"

export const GET = async () => Response.json(await readFlags(settingsPath))
