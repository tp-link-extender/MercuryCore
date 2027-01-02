import { loadProfile } from "../../../user/[username]/loadProfile.ts"
import type { PageServerLoadEvent } from "./$types"

export const load = (event: PageServerLoadEvent) => loadProfile(event, true)
