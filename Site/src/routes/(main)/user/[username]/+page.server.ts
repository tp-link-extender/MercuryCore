import type { PageServerLoadEvent } from "./$types"
import { loadProfile } from "./loadProfile.ts"

export const load = (event: PageServerLoadEvent) => loadProfile(event, false)
