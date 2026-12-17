export class FriendSearch {
	#timer?: ReturnType<typeof setTimeout>
	#destination?: URL

	schedule(submit: () => void): void {
		clearTimeout(this.#timer)
		this.#timer = setTimeout(submit, 250)
	}

	cancel(): void {
		clearTimeout(this.#timer)
		this.#destination = undefined
	}

	isSearch(type: string, url?: URL): boolean {
		return (
			type === "goto" &&
			url !== undefined &&
			url.href === this.#destination?.href
		)
	}

	async submit(
		href: string,
		value: string,
		navigate: (url: URL) => Promise<void>
	): Promise<void> {
		clearTimeout(this.#timer)
		const destination = new URL(href)
		const query = value.trim()
		if (query !== (destination.searchParams.get("q")?.trim() ?? ""))
			destination.searchParams.delete("p")
		if (query) destination.searchParams.set("q", query)
		else destination.searchParams.delete("q")

		if (destination.href === (this.#destination?.href ?? href)) return
		this.#destination = destination
		try {
			await navigate(destination)
		} catch (error) {
			if (this.#destination !== destination) return
			this.#destination = undefined
			throw error
		}
	}
}
