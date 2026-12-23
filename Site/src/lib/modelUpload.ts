import { formatNumber } from "#lib/i18n.ts"
import { m } from "#lib/paraglide/messages.js"

export const modelUploadMaxBytes = 20_000_000
export const modelUploadAccept = ".rbxm,.rbxmx"

const maxMegabytes = (): string => formatNumber(modelUploadMaxBytes / 1_000_000)

export const modelUploadHelp = (): string =>
	m.model_upload_help({ maxMB: maxMegabytes() })
export const modelUploadTooLarge = (): string =>
	m.model_upload_too_large({ maxMB: maxMegabytes() })
