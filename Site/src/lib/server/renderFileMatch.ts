import type { RenderType } from "./requestRender.ts"

/**
 * Builds a `waitForChange` matcher for the file a render writes. An avatar may be a legacy PNG or a versioned PNG. The model alone does not complete a request for an image.
 */
export function renderFileMatcher(
	renderType: RenderType,
	relativeId: string | number
): (filename: string | null) => boolean {
	const id = relativeId.toString()
	if (renderType === "Place") {
		const prefix = `place-${id}-`
		return filename => {
			if (!filename?.startsWith(prefix)) return filename === `place-${id}`
			return /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(
				filename.slice(prefix.length)
			)
		}
	}
	if (renderType === "Avatar") {
		const prefix = `${id}-`
		return filename =>
			!!filename?.startsWith(prefix) &&
			/^(?:\w+-)?(?:head|body)\.png$/.test(filename.slice(prefix.length))
	}
	return filename => filename === id
}
