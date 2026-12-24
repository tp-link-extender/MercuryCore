import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { m } from "#lib/paraglide/messages.js"
import { getLocale, isLocale, type Locale } from "#lib/paraglide/runtime.js"
import config from "#lib/server/config.ts"
import { issueRecoveryToken } from "#lib/server/db/accounts.ts"
import { sendEmail } from "#lib/server/email.ts"
import { ratelimitRemote, ratelimitRemoteKey } from "#lib/server/ratelimit.ts"
import { createToken, hashToken } from "#lib/server/token.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	// TODO: work when emails are turned off
	email: type("string <= 254")
		.and(type(/^[^\s@]+@[^\s@]+$/))
		.configure({
			problem: "must be a valid RFC-5321 email address",
		}),
})

const sendRecoveryEmail = (email: string, token: string, locale: Locale) => {
	const siteUrl = `https://${config.Domain}`
	const link = `${siteUrl}/recover/${token}`
	return sendEmail(
		email,
		m.recover_email_subject({ siteName: config.Name }, { locale }),
		m.recover_email_body(
			{ link, siteName: config.Name, siteUrl },
			{ locale }
		)
	)
}

// Nodemailer's error messages can include the recipient's address (for example "Recipient address rejected: ..."), so only the error codes are logged
function logSendError(err: unknown): void {
	const { code, responseCode } = (err ?? {}) as {
		code?: string
		responseCode?: number
	}
	console.error(
		`Failed to send recovery email (code ${code ?? "unknown"}, SMTP response ${responseCode ?? "none"})`
	)
}

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ email }, issues) => {
		const { getClientAddress } = getRequestEvent()

		const limit = ratelimitRemote(issues, "recover", getClientAddress, 30)
		if (limit) invalid(limit)

		// Per address, so rotating addresses can't flood one mailbox
		const emailLimit = ratelimitRemoteKey(
			issues,
			"recoverEmail",
			email.trim().toLowerCase(),
			3600,
			5
		)
		if (emailLimit) invalid(emailLimit)

		const token = createToken()

		const user = await issueRecoveryToken(email, hashToken(token))

		const requestLocale = getLocale()
		// Not awaited, so the response time doesn't reveal whether an email address is registered
		if (user) {
			const emailLocale = isLocale(user.locale)
				? user.locale
				: requestLocale
			// Sent to the address on the account rather than the one typed: lowercasing folds some characters together (the Kelvin sign becomes "k"), so a different mailbox can match the account
			sendRecoveryEmail(user.email, token, emailLocale).catch(
				logSendError
			)
		}

		return {
			success: m.recover_success(undefined, {
				locale: requestLocale,
			}),
		}
	}
)
