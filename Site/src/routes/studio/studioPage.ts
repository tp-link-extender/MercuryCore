/** Studio pages use normal form posts, inline CSS and no client-side runtime. */
export function studioPage(
	locals: App.Locals,
	{ head, body }: { head: string; body: string },
	css: string,
	status = 200
): Response {
	return new Response(
		`<!doctype html><html lang="${locals.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<style>${css}</style></head><body>${body}</body></html>`,
		{
			headers: {
				"cache-control": "private, no-store",
				"content-security-policy":
					"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
				"content-type": "text/html; charset=utf-8",
				"x-frame-options": "DENY",
			},
			status,
		}
	)
}
