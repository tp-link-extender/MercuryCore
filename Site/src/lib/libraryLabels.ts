import type { libraryTabs } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"

export const libraryLabels = (): {
	[tab in (typeof libraryTabs)[number]]: string
} => ({
	Audio: m.library_audio(),
	Decals: m.library_decals(),
	Meshes: m.library_meshes(),
	Models: m.library_models(),
	Scripts: m.library_scripts(),
})
