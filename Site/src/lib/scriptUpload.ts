import { formatNumber } from "#lib/i18n.ts"
import { m } from "#lib/paraglide/messages.js"

export const scriptUploadMaxBytes = 10_000_000
export const scriptUploadAccept = ".lua"

const maxMegabytes = (): string =>
	formatNumber(scriptUploadMaxBytes / 1_000_000)

export const scriptUploadHelp = (): string =>
	m.script_upload_help({ maxMB: maxMegabytes() })
export const scriptUploadTooLarge = (): string =>
	m.script_upload_too_large({ maxMB: maxMegabytes() })
