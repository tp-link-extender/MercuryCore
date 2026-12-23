export class SearchNavigation {
	#timer?: ReturnType<typeof setTimeout>
	#destination?: URL

	schedule(submit: () => void, delay = 250): void {
		clearTimeout(this.#timer)
		this.#timer = setTimeout(submit, delay)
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
		navigate: (url: URL) => Promise<void>,
		target = href
	): Promise<void> {
		clearTimeout(this.#timer)
		const destination = new URL(target, href)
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
