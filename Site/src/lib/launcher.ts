import { encode } from "./urlName.ts"

/** Include the native Client and tablets, even when they omit the Mobile token. */
export const isMobileRequest = ({ headers }: Request): boolean =>
	headers.get("sec-ch-ua-mobile") === "?1" ||
	/android|iphone|ipad|ipod|\bmobile\b/i.test(headers.get("user-agent") ?? "")

export const compatibleDevice = (
	place: { clientVersion: number | string; mobileEnabled: boolean },
	mobile: boolean
): boolean =>
	!mobile || (Number(place.clientVersion) === 2016 && place.mobileEnabled)

/** The Android Client reads the place ID from the WebView URL when it handles a launch. */
export const quickPlayPath = (
	userAgent: string,
	place: { id: number | string; name: string }
): string | undefined =>
	/\b(?:ROBLOX Android App|MercuryAndroid\/)/.test(userAgent)
		? `/place/${place.id}/${encode(place.name)}`
		: undefined

/** The platform a visitor's browser runs on, as far as the launcher downloads are concerned. */
export type LauncherPlatform = "android" | "ios" | "linux" | "windows" | "other"

/** The launcher file for each platform that has one, served from the setup domain. */
const launcherFiles = Object.freeze({
	android: "android/Mercury.apk",
	linux: "MercuryLauncher_linux-x64",
	windows: "MercuryLauncher_win-x64.exe",
})

/** The Site resolves the versioned IPA when the download is requested. */
export const launcherUrl = (
	domain: string,
	platform: LauncherPlatform
): string =>
	platform === "ios"
		? "/download/ios"
		: `https://setup.${domain}/${launcherFiles[platform === "other" ? "windows" : platform]}`

/**
 * Works out the launcher platform from a User-Agent header. Android and Chrome OS also say "Linux", so they're checked first, and anything else, such as macOS, is "other".
 * @param userAgent The User-Agent header of the request, if it has one.
 */
export const launcherPlatform = (
	userAgent: string | null | undefined
): LauncherPlatform => {
	if (!userAgent || /cros/i.test(userAgent)) return "other"
	if (/android/i.test(userAgent)) return "android"
	if (/iphone|ipad|ipod/i.test(userAgent)) return "ios"
	if (/windows/i.test(userAgent)) return "windows"
	if (/linux|x11/i.test(userAgent)) return "linux"
	return "other"
}

/** The first item is the main download. Keep Windows as the fallback for unknown platforms. */
export const downloadOrder = Object.freeze({
	android: ["android", "ios", "windows", "linux"],
	ios: ["ios", "android", "windows", "linux"],
	linux: ["linux", "windows", "android", "ios"],
	other: ["windows", "linux", "android", "ios"],
	windows: ["windows", "linux", "android", "ios"],
} as const)
