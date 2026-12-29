import { readLimited } from "./readLimited.ts"

type ReleaseFetch = (url: string, options: RequestInit) => Promise<Response>

/** Check the native Android Client before claiming its single-use game ticket. Older builds only report their version name. */
export async function androidJoinStatus(
	agent: string | null,
	domain: string,
	getRelease: ReleaseFetch = fetch
): Promise<"allowed" | "outdated" | "unavailable"> {
	if (!agent || !/\b(?:ROBLOX Android App|MercuryAndroid\/)/.test(agent))
		return "allowed"

	const code = /\bMercuryAndroid\/([1-9]\d{0,9})(?:\s|$)/.exec(agent)?.[1]
	const name = /\bROBLOX Android App (\S+)/.exec(agent)?.[1]
	if (!code && (!name || agent.includes("MercuryAndroid/"))) return "outdated"

	try {
		const response = await getRelease(
			`https://setup.${domain}/android/version.json`,
			{
				headers: { "Cache-Control": "no-cache" },
				redirect: "error",
				signal: AbortSignal.timeout(5000),
			}
		)
		if (response.status !== 200) return "unavailable"
		const bytes = await readLimited(response, 8192)
		const release = JSON.parse(new TextDecoder().decode(bytes))
		if (
			release?.packageName !== "com.mercury.client" ||
			release.file !== "Mercury.apk" ||
			!Number.isInteger(release.versionCode) ||
			release.versionCode < 1 ||
			release.versionCode > 2147483647 ||
			typeof release.versionName !== "string" ||
			!release.versionName
		)
			return "unavailable"

		const current = code
			? Number(code) >= release.versionCode
			: name === release.versionName
		return current ? "allowed" : "outdated"
	} catch {
		return "unavailable"
	}
}
