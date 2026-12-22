const previewPageSize = 64 * 1024

/** Keep source pages bounded while preserving surrogate pairs and CRLF line endings. */
export function scriptPreviewPages(source: string): string[] {
	const pages: string[] = []
	let start = 0
	while (start < source.length) {
		let end = Math.min(start + previewPageSize, source.length)
		if (end < source.length) {
			const last = source.codePointAt(end - 1)
			if (
				(last !== undefined && last > 0xffff) ||
				(last === 13 && source.codePointAt(end) === 10)
			)
				end--
			// Prefer a complete line when there is room, including its original line ending.
			const midpoint = start + previewPageSize / 2
			const newline = source.slice(midpoint, end).lastIndexOf("\n")
			if (newline !== -1) end = midpoint + newline + 1
		}
		pages.push(source.slice(start, end))
		start = end
	}
	return pages
}
