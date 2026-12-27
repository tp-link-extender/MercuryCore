import { m } from "#lib/paraglide/messages.js"

// Built on each call, so the names follow the locale of the request
const permissions = (): string[][] => [
	["white", "fa-user", m.lib_permission_user()],
	["aqua", "fa-check", m.lib_permission_verified()],
	["violet", "fa-hammer", m.lib_permission_catalog_manager()],
	["orange", "fa-shield-alt", m.lib_permission_moderator()],
	["crimson", "fa-scale-balanced", m.lib_permission_administrator()],
]

const permissionMembershipTypes = Object.freeze([
	"None",
	"BuildersClub", // ig since we have little use for this @tm
	"BuildersClub",
	"TurboBuildersClub",
	"OutrageousBuildersClub",
])

export const membershipType = (permissionLevel: number) =>
	`Enum.MembershipType.${permissionMembershipTypes[permissionLevel - 1]}`

export const hasMembership = (permissionLevel: number): boolean =>
	(permissionMembershipTypes[permissionLevel - 1] ?? "None") !== "None"

export const autoApproveAssets = (permissionLevel: number): boolean =>
	permissionLevel >= 3

export const canManageLimiteds = (level: number): boolean =>
	level === 3 || level === 5

const permissionLevel = (level: number) => permissions()[level - 1]

export default permissionLevel
