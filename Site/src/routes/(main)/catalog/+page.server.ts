import { browseAssets } from "#lib/server/assetBrowse.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = event => browseAssets(event, "catalog")
