import { SvelteMap } from "svelte/reactivity"

// Only updated in the browser after a render has been published.
const versions = new SvelteMap<string, string>()

export function refreshHeadshots(username: string, version: string): void {
	versions.set(username.toLowerCase(), version)
}

export function headshotUrl(username: string): string {
	const version = versions.get(username.toLowerCase())
	const path = `/api/avatar/${encodeURIComponent(username)}`
	return version ? `${path}?r=${encodeURIComponent(version)}` : path
}
