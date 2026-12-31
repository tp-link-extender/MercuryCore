import { readLimited } from "./readLimited.ts"

/** Match the iOS Client's release format and keep the download on the setup domain. */
export async function iosDownload(
	domain: string,
	getRelease: (url: string, options: RequestInit) => Promise<Response> = fetch
): Promise<string | undefined> {
	const base = `https://setup.${domain}/ios/`
	try {
		const response = await getRelease(`${base}version.json`, {
			headers: { "Cache-Control": "no-cache" },
			redirect: "error",
			signal: AbortSignal.timeout(5000),
		})
		if (response.status !== 200) return
		const release = JSON.parse(
			new TextDecoder().decode(await readLimited(response, 8192))
		)
		if (
			release?.packageName !== "com.mercury.client" ||
			!Number.isInteger(release.versionCode) ||
			release.versionCode < 1 ||
			release.versionCode > 2_147_483_647 ||
			release.file !== `Mercury-${release.versionCode}.ipa` ||
			!Number.isInteger(release.size) ||
			release.size < 1 ||
			release.size > 536_870_912 ||
			typeof release.versionName !== "string" ||
			release.versionName.length > 64 ||
			!/^\d+(?:\.\d+)*$/.test(release.versionName) ||
			typeof release.sha256 !== "string" ||
			!/^[a-f0-9]{64}$/.test(release.sha256)
		)
			return
		return `${base}${release.file}`
	} catch {
		return
	}
}
