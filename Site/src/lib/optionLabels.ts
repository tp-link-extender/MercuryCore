import { typeToNumber } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import type { RenderType, Status } from "#lib/server/db/renders.ts"
import { typeLabel } from "#lib/typeLabel.ts"
import type reports from "../routes/(legal)/report/reports"
import type moderationOptions from "../routes/(main)/admin/moderation/moderationOptions"

// Display names for option values, which stay in English as they are submitted and stored

const moderationActions: { [_: string]: () => string } = Object.freeze({
	Ban: m.public_moderation_title_ban,
	Termination: m.public_moderation_title_termination,
	Unban: m.admin_unban,
	Warning: m.public_moderation_title_warning,
} satisfies { [_ in (typeof moderationOptions)[number]]: () => string })

const reportCategories: { [_: string]: () => string } = Object.freeze({
	"Account theft": m.public_report_category_account_theft,
	Dating: m.public_report_category_dating,
	Exploiting: m.public_report_category_exploiting,
	"Harassment or discrimination": m.public_report_category_harassment,
	"Inappropriate content": m.public_report_category_inappropriate,
	"Personal information (displaying their own or asking for others')":
		m.public_report_category_personal_information,
	Scamming: m.public_report_category_scamming,
	Spam: m.public_report_category_spam,
	"Suspected under 13 user": m.public_report_category_underage,
	Swearing: m.public_report_category_swearing,
	Threats: m.public_report_category_threats,
} satisfies { [_ in (typeof reports)[number]]: () => string })

export const moderationActionLabel = (action: string): string =>
	moderationActions[action]?.() ?? action

export const reportCategoryLabel = (category: string): string =>
	reportCategories[category]?.() ?? category

export const assetTypeNameLabel = (name: string): string =>
	typeLabel(typeToNumber[name]) ?? name

const renderTypes: { [_: string]: () => string } = Object.freeze({
	Avatar: m.asset_type_avatar,
	Clothing: m.catalog_clothing,
	Head: m.asset_type_head,
	LeftArm: m.asset_body_part_left_arm,
	LeftLeg: m.asset_body_part_left_leg,
	Mesh: m.asset_type_mesh,
	Model: m.asset_type_model,
	Package: m.asset_type_package,
	Place: m.admin_render_type_place,
	Preview: m.account_preview,
	RightArm: m.asset_body_part_right_arm,
	RightLeg: m.asset_body_part_right_leg,
	Torso: m.asset_body_part_torso,
} satisfies { [_ in RenderType]: () => string })

const renderStatuses: { [_: string]: () => string } = Object.freeze({
	Completed: m.admin_render_status_completed,
	Error: m.admin_render_status_error,
	Pending: m.admin_render_status_pending,
	Rendering: m.admin_render_status_rendering,
} satisfies { [_ in Status]: () => string })

const auditActions: { [_: string]: () => string } = Object.freeze({
	Account: m.account_tab_account,
	Administration: m.admin_category_administration,
	Economy: m.nav_economy,
	Moderation: m.admin_category_moderation,
})

export const renderTypeLabel = (type: string): string =>
	renderTypes[type]?.() ?? type

export const renderStatusLabel = (status: string): string =>
	renderStatuses[status]?.() ?? status

export const auditActionLabel = (action: string): string =>
	auditActions[action]?.() ?? action
