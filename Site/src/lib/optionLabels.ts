import { typeToNumber } from "#lib/assetTypes.ts"
import { m } from "#lib/paraglide/messages.js"
import { typeLabel } from "#lib/typeLabel.ts"
import type reports from "../routes/(legal)/report/reports"
import type moderationOptions from "../routes/(main)/admin/moderation/moderationOptions"

// Display names for option values, which stay in English as they are submitted and stored

const moderationActions: {
	[_ in (typeof moderationOptions)[number]]: () => string
} = Object.freeze({
	Ban: m.public_moderation_title_ban,
	Termination: m.public_moderation_title_termination,
	Unban: m.admin_unban,
	Warning: m.public_moderation_title_warning,
})

const reportCategories: {
	[_ in (typeof reports)[number]]: () => string
} = Object.freeze({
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
})

export const moderationActionLabel = (action: string): string =>
	moderationActions[action as keyof typeof moderationActions]?.() ?? action

export const reportCategoryLabel = (category: string): string =>
	reportCategories[category as keyof typeof reportCategories]?.() ?? category

export const assetTypeNameLabel = (name: string): string =>
	typeLabel(typeToNumber[name]) ?? name
