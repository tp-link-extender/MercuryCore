import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { reportPath } from "#lib/reportUrl.ts"
import { authorise } from "#lib/server/auth.ts"
import { reporteeOf, submitReport } from "#lib/server/db/moderation.ts"
import { ratelimitRemote } from "#lib/server/ratelimit.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import reports from "./reports"

const schema = type({
	category: type.enumerated(...reports).describe("a valid report category"),
	"note?": "string <= 1000",
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ category, note }, issues) => {
		const { locals, url, getClientAddress } = getRequestEvent()
		const { user } = await authorise(locals)

		const username = url.searchParams.get("user")
		const rawReportUrl = url.searchParams.get("url")
		if (!username || !rawReportUrl)
			invalid(issues(m.public_report_missing_fields()))

		const reportUrl = reportPath(rawReportUrl)
		if (!reportUrl) invalid(issues(m.public_report_invalid_url()))

		const reportee = await reporteeOf(username)
		if (!reportee) invalid(issues(m.public_report_invalid_user()))

		const limit = ratelimitRemote(issues, "report", getClientAddress, 120)
		if (limit) invalid(limit)

		await submitReport({
			category,
			note: note?.trim(),
			reportee,
			reportUrl,
			user: user.id,
		})

		return { success: m.public_report_sent() }
	}
)
