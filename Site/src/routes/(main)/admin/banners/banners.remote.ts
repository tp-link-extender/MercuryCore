import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import {
	activeBannerCount,
	createBanner,
	updateBanner as updateBannerRecord,
} from "#lib/server/db/banners.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const createSchema = type({
	bannerColour: "string",
	bannerText: "string <= 100",
	"bannerTextLight?": "boolean",
})

const deleteSchema = type({
	id: "string",
})

const visibilitySchema = type({
	action: type.enumerated("show", "hide"),
	id: "string",
})

const bodySchema = type({
	bannerBody: "string <= 100",
	id: "string",
})

const textLightSchema = type({
	"bannerTextLight?": "boolean",
	id: "string",
})

function updateBanner(
	user: { id: string },
	id: string,
	action: string,
	changes: { [_: string]: unknown },
	detail = ""
): Promise<boolean> {
	return updateBannerRecord({
		action,
		banner: id,
		changes,
		detail,
		user: Record("user", user.id),
	})
}

// Rejections of the forms with typed values are thrown with invalid rather than returned, so the form keeps the values that were submitted. A returned issue counts as a success to the client, which resets the form
export const formData: ClientForm<typeof createSchema.infer> = form(
	createSchema,
	async ({ bannerText, bannerColour, bannerTextLight }, issues) => {
		const { locals, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals, 5)

		if (!bannerText || !bannerColour)
			invalid(issues(m.admin_missing_fields()))
		if ((await activeBannerCount()) >= 3)
			invalid(issues(m.admin_too_many_banners()))

		const limit = ratelimitRemote(
			issues,
			"createBanner",
			getClientAddress,
			30
		)
		if (limit) invalid(limit)

		await createBanner({
			bgColour: bannerColour,
			body: bannerText,
			creator: Record("user", user.id),
			textLight: Boolean(bannerTextLight),
		})

		return { success: m.admin_banner_created() }
	}
)

export const deleteForm = form(deleteSchema, async ({ id }, issues) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 5)

	if (!(await updateBanner(user, id, "Delete", { deleted: true })))
		return issues(m.admin_banner_not_found())
})

export const visibilityForm = form(
	visibilitySchema,
	async ({ action, id }, issues) => {
		const { locals } = getRequestEvent()
		const { user } = await authorise(locals, 5)

		const active = action === "show"
		if (active && (await activeBannerCount()) >= 3)
			return issues(m.admin_too_many_banners())

		const name = active ? "Show" : "Hide"
		if (!(await updateBanner(user, id, name, { active })))
			return issues(m.admin_banner_not_found())

		return {
			success: active
				? m.admin_banner_activated()
				: m.admin_banner_deactivated(),
		}
	}
)

export const bodyForm = form(bodySchema, async ({ bannerBody, id }, issues) => {
	const { locals } = getRequestEvent()
	const { user } = await authorise(locals, 5)

	if (!bannerBody) invalid(issues(m.admin_missing_fields()))

	const changes = { body: bannerBody }
	const detail = ` text to "${bannerBody}"`
	if (!(await updateBanner(user, id, "Edit", changes, detail)))
		invalid(issues(m.admin_banner_not_found()))

	return { success: m.admin_banner_text_saved() }
})

export const textLightForm = form(
	textLightSchema,
	async ({ bannerTextLight, id }, issues) => {
		const { locals } = getRequestEvent()
		const { user } = await authorise(locals, 5)

		const textLight = Boolean(bannerTextLight)
		const detail = ` text colour to ${textLight ? "light" : "dark"}`
		if (!(await updateBanner(user, id, "Edit", { textLight }, detail)))
			return issues(m.admin_banner_not_found())

		return { success: m.admin_text_colour_saved() }
	}
)
