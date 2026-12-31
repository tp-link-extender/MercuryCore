import { createHash } from "node:crypto"
import { studioInsertGrant } from "#lib/server/studioInsertion.ts"
import { ORBITER_KEY } from "$app/env/private"

/** Only the 2013 Toolbox supplies a static bridge script. */
export function studioPage(
	locals: App.Locals,
	{ head, body }: { head: string; body: string },
	css: string,
	status = 200,
	bridge = ""
): Response {
	const script = bridge.replaceAll("\r\n", "\n")
	const policy = script
		? `; connect-src 'self'; script-src 'sha256-${createHash("sha256").update(script).digest("base64")}'`
		: ""
	const grant =
		locals.session && locals.user && !locals.moderated && status === 200
			? studioInsertGrant(locals.session, ORBITER_KEY)
			: undefined
	return new Response(
		`<!doctype html><html lang="${locals.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<style>${css}</style></head><body>${body}${script && `<script>${script}</script>`}</body></html>`,
		{
			headers: {
				...(grant ? { "x-studio-insert": grant } : {}),
				"cache-control": "private, no-store",
				"content-security-policy": `default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'${
					policy
				}`,
				"content-type": "text/html; charset=utf-8",
				"x-frame-options": "DENY",
			},
			status,
		}
	)
}
