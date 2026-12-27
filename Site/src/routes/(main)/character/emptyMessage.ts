import { m } from "#lib/paraglide/messages.js"

// Keyed by inventory and character tab names, with a whole sentence for each so that translations can agree with the noun
const messages: { [_: string]: () => string } = Object.freeze({
	Audio: m.asset_none_audio,
	"Body parts": m.asset_none_body_parts,
	Decals: m.asset_none_decals,
	Faces: m.asset_none_faces,
	Gear: m.asset_none_gear,
	Hats: m.asset_none_hats,
	Heads: m.asset_none_heads,
	"Left Arm": m.asset_none_left_arm,
	"Left Leg": m.asset_none_left_leg,
	Meshes: m.asset_none_meshes,
	Models: m.asset_none_models,
	Packages: m.asset_none_packages,
	Pants: m.asset_none_pants,
	"Right Arm": m.asset_none_right_arm,
	"Right Leg": m.asset_none_right_leg,
	Scripts: m.asset_none_scripts,
	Shirts: m.asset_none_shirts,
	"T-Shirts": m.asset_none_tshirts,
	Torso: m.asset_none_torso,
})

export const emptyMessage = (tab: string): string | undefined =>
	messages[tab]?.()
