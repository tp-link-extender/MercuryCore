import { formatNumber } from "#lib/i18n.ts"
import { m } from "#lib/paraglide/messages.js"

export const audioUploadMaxBytes = 20_000_000
export const audioUploadMaxSeconds = 360

export const audioUploadAccept =
	"audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/opus,audio/flac,audio/x-flac,.mp3,.wav,.ogg,.oga,.opus,.flac,audio/midi,audio/x-midi,.mid"
const maxMegabytes = (): string => formatNumber(audioUploadMaxBytes / 1_000_000)
const maxMinutes = (): string => formatNumber(audioUploadMaxSeconds / 60)

export const audioUploadHelp = (): string =>
	m.audio_upload_help({ maxMB: maxMegabytes(), maxMinutes: maxMinutes() })
export const audioUploadTooLarge = (): string =>
	m.audio_upload_too_large({ maxMB: maxMegabytes() })
export const audioUploadTooLong = (): string =>
	m.audio_upload_too_long({ maxMinutes: maxMinutes() })
