import { error, redirect } from "@sveltejs/kit"
import { m } from "#lib/paraglide/messages.js"
import { reportPath } from "#lib/reportUrl.ts"
import { authorise } from "#lib/server/auth.ts"
import { reporteeOf } from "#lib/server/db/moderation.ts"
import type { PageServerLoadEvent } from "./$types"

export async function load({ locals, url }: PageServerLoadEvent) {
	await authorise(locals)

	const reportee = url.searchParams.get("user")
	const rawReportUrl = url.searchParams.get("url")
	// Without a user and URL there is nothing to report, so this goes home rather than to an error page
	if (!reportee || !rawReportUrl) redirect(302, "/home")

	const reportedUrl = reportPath(rawReportUrl)
	if (!reportedUrl) error(400, m.public_report_invalid_url())

	const reporteeUser = await reporteeOf(reportee)
	if (!reporteeUser) error(400, m.public_report_invalid_user())

	return {
		reportee,
		url: reportedUrl,
	}
}
