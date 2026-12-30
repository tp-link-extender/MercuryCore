export interface RenderUpdate {
	body?: Uint8Array<ArrayBuffer>
	head?: Uint8Array<ArrayBuffer>
	scene?: Uint8Array
	status: string
}

const newline = 10

/**
 * Splits a render status update from the RCCService proxy into its status line and images.
 * The proxy sends the status, a newline, the body and head lengths as 32-bit big-endian integers, then the body and head images, optionally followed by the RCC scene.
 * @param content The raw request body.
 * @returns The status, and the body and head images when they were sent.
 */
export function parseRenderUpdate(content: Uint8Array): RenderUpdate {
	const statusEnd = content.indexOf(newline)
	if (statusEnd === -1) return { status: new TextDecoder().decode(content) }

	const status = new TextDecoder().decode(content.slice(0, statusEnd))
	const rest = content.subarray(statusEnd + 1)
	if (rest.length < 8) return { status }

	const lengths = new DataView(rest.buffer, rest.byteOffset, 8)
	const bodyLength = lengths.getUint32(0)
	const headLength = lengths.getUint32(4)

	const bodyStart = 8
	const headStart = bodyStart + bodyLength

	// Refuse lengths the body doesn't hold, rather than slicing short and storing a truncated image
	if (headStart + headLength > rest.length)
		throw new Error(
			`render update claims ${bodyLength} body and ${headLength} head bytes, but only ${rest.length - bodyStart} were sent`
		)

	return {
		body: bodyLength > 0 ? rest.slice(bodyStart, headStart) : undefined,
		head:
			headLength > 0
				? rest.slice(headStart, headStart + headLength)
				: undefined,
		scene:
			rest.length > headStart + headLength
				? rest.subarray(headStart + headLength)
				: undefined,
		status,
	}
}
