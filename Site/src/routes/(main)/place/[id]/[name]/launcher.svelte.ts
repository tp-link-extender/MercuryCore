import customProtocol from "./customprotocol"
import { join, start } from "./play.remote"

export type LauncherState =
	| "not installed"
	| "waiting"
	| "starting"
	| "ready"
	| "success"
	| "fail"
	| "full"

interface LauncherPlace {
	id: string
	privateTicket: string
}

interface LauncherDeps {
	/** Each dep is read at action time, so client-side navigation between places stays correct. */
	clientVersion(): string | number
	orbiterURL(): string
	place(): LauncherPlace
	scheme(): string
}

/** Waits for the Orbiter to report readiness before launching the Client. */
export class PlaceLauncher {
	current = $state<LauncherState>("not installed")
	/** The status popover element, bound from the page template. */
	popover: HTMLDivElement | undefined

	#eventSource: EventSource | undefined
	#launchTimer: ReturnType<typeof setTimeout> | undefined
	#cancelProtocol: (() => void) | undefined
	#destroyed = false
	readonly #deps: LauncherDeps

	constructor(deps: LauncherDeps) {
		this.#deps = deps
	}

	readonly #launch = (joinscripturl: string) => {
		this.#cancelProtocol = customProtocol(
			joinscripturl,
			() => {
				// this isn't a guarantee that the game has succeeded in launching, but it's a decent guess I guess??
				this.current = "success"
				clearTimeout(this.#launchTimer)
				this.#launchTimer = setTimeout(
					() => this.popover?.hidePopover(),
					16000
				)
			},
			() => {
				this.current = "not installed"
			}
		)
	}

	readonly #begin = async (
		place: LauncherPlace,
		joinUri: string
	): Promise<void> => {
		try {
			await start({
				id: place.id,
				privateTicket: place.privateTicket,
			})
		} catch {
			if (!this.#destroyed) this.current = "fail"
			return
		}

		if (this.#destroyed) return
		this.#eventSource?.close()
		const es = new EventSource(`${this.#deps.orbiterURL()}/${place.id}`)
		this.#eventSource = es
		const done = () => {
			es.close()
			if (this.#eventSource === es) this.#eventSource = undefined
		}
		es.addEventListener("message", (e: MessageEvent<string>) => {
			if (this.#eventSource !== es) return
			const status = e.data
			if (status === "1") this.current = "starting"
			else if (status === "2") {
				this.current = "ready"
				this.#launch(joinUri)
				done()
			} else if (status === "0") {
				this.current = "fail"
				done()
			}
		})
		es.addEventListener("error", () => {
			if (this.#eventSource !== es) return
			this.current = "fail"
			done()
		})
	}

	readonly #busy = () =>
		this.current === "waiting" || this.current === "starting"

	/** The main Play button: fetch a join ticket, then start joining. */
	joinPlace = async () => {
		if (this.#destroyed || this.#busy()) return
		clearTimeout(this.#launchTimer)
		this.#cancelProtocol?.()
		this.current = "waiting"

		const place = this.#deps.place()
		let ticket: string
		try {
			const { full, ticket: joinTicket } = await join({
				id: place.id,
				privateTicket: place.privateTicket,
			})
			if (this.#destroyed) return
			if (full) {
				this.current = "full"
				return
			}
			if (!joinTicket) {
				this.current = "fail"
				return
			}
			ticket = joinTicket
		} catch {
			if (!this.#destroyed) this.current = "fail"
			return
		}

		// JoinScript is my favourite programming language (-i mean scripting language)
		const joinUri =
			this.#deps.scheme() + this.#deps.clientVersion() + ticket
		await this.#begin(place, joinUri)
	}

	destroy = () => {
		this.#destroyed = true
		this.#eventSource?.close()
		this.#eventSource = undefined
		this.#cancelProtocol?.()
		clearTimeout(this.#launchTimer)
	}
}
