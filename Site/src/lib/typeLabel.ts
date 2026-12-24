import { m } from "#lib/paraglide/messages.js"

// Display names for the asset types in #lib/assetTypes.ts, which are also used as identifiers
const labels: { [_: number]: () => string } = Object.freeze({
	1: m.asset_type_image,
	2: m.asset_type_tshirt,
	3: m.asset_type_audio,
	4: m.asset_type_mesh,
	5: m.asset_type_script,
	8: m.asset_type_hat,
	10: m.asset_type_model,
	11: m.asset_type_shirt,
	12: m.asset_type_pants,
	13: m.asset_type_decal,
	16: m.asset_type_avatar,
	17: m.asset_type_head,
	18: m.asset_type_face,
	19: m.asset_type_gear,
	24: m.asset_type_animation,
	25: m.asset_type_arms,
	26: m.asset_type_legs,
	27: m.asset_type_torso,
	28: m.asset_type_right_arm,
	29: m.asset_type_left_arm,
	30: m.asset_type_left_leg,
	31: m.asset_type_right_leg,
	32: m.asset_type_package,
	35: m.asset_type_app,
	37: m.asset_type_code,
	38: m.asset_type_plugin,
	42: m.asset_type_face_accessory,
})

export const typeLabel = (type: number): string | undefined => labels[type]?.()
