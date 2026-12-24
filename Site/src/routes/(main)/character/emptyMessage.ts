import { m } from "#lib/paraglide/messages.js"

// Keyed by inventory and character tab names, with a whole sentence for each so that translations can agree with the noun
const messages: { [_: string]: () => string } = Object.freeze({
	"Body parts": m.asset_none_body_parts,
	Decals: m.asset_none_decals,
	Faces: m.asset_none_faces,
	Gear: m.asset_none_gear,
	Hats: m.asset_none_hats,
	Heads: m.asset_none_heads,
	"Left Arm": m.asset_none_left_arm,
	"Left Leg": m.asset_none_left_leg,
	Packages: m.asset_none_packages,
	Pants: m.asset_none_pants,
	"Right Arm": m.asset_none_right_arm,
	"Right Leg": m.asset_none_right_leg,
	Shirts: m.asset_none_shirts,
	"T-Shirts": m.asset_none_tshirts,
	Torso: m.asset_none_torso,
})

export const emptyMessage = (tab: string): string | undefined =>
	messages[tab]?.()
