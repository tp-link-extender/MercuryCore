// Typeahead for listbox-style widgets: typed letters jump to the next item starting with what was typed, wrapping around at the end. Pressing the same key repeatedly cycles through the items starting with that letter, and the buffer clears after `timeout` milliseconds of quiet.

export class Typeahead {
	#buffer = ""
	#timer: ReturnType<typeof setTimeout> | undefined
	readonly timeout: number

	constructor(timeout = 500) {
		this.timeout = timeout
	}

	get buffer(): string {
		return this.#buffer
	}

	clear = (): void => {
		this.#buffer = ""
		if (this.#timer !== undefined) clearTimeout(this.#timer)
		this.#timer = undefined
	}

	// Returns the index of the next matching item, or -1 when nothing matches
	search = (
		letter: string,
		items: readonly string[],
		currentIndex: number
	): number => {
		if (!/^[a-zA-Z]$/.test(letter)) return -1
		if (items.length === 0) return -1

		const char = letter.toLowerCase()
		const previous = this.#buffer
		this.#buffer += char

		if (this.#timer !== undefined) clearTimeout(this.#timer)
		this.#timer = setTimeout(() => this.clear(), this.timeout)

		// Repeating one letter searches for that letter alone, starting after the current item, so it cycles through matches. Anything else searches for the whole buffer, including the current item when it still matches.
		const repeated =
			previous.length > 0 && previous.split("").every(c => c === char)
		const query = repeated ? char : this.#buffer
		const start =
			repeated || previous.length === 0 ? currentIndex + 1 : currentIndex

		const offset = items.length
		for (let step = 0; step < offset; step++) {
			const index = (start + step + offset) % offset
			if (items[index].toLowerCase().startsWith(query)) return index
		}
		return -1
	}
}
