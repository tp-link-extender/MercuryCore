import customProtocol from "./customprotocol"
import { join, start } from "./play.remote"

export type LauncherState =
	| "not installed"
	| "waiting"
	| "starting"
	| "ready"
	| "success"
	| "fail"

interface LauncherPlace {
	id: string
	privateTicket: string
}

interface LauncherDeps {
	/** Each dep is read at action time, so client-side navigation between places stays correct. */
	clientVersion: () => string | number
	orbiterURL: () => string
	place: () => LauncherPlace
	scheme: () => string
}

/** Owns the place-launch flow: ticket, optional dedicated-server start, orbiter readiness events, and the protocol handoff to the client. The public entry points guard against double-clicks with parallel attempts; internal steps call #begin directly once a guard has passed. */
export class PlaceLauncher {
	current = $state<LauncherState>("not installed")
	/** The status popover element, bound from the page template. */
	popover: HTMLDivElement | undefined

	#eventSource: EventSource | undefined
	#launchTimer: ReturnType<typeof setTimeout> | undefined
	readonly #deps: LauncherDeps

	constructor(deps: LauncherDeps) {
		this.#deps = deps
	}

	readonly #launch = (joinscripturl: string) => {
		customProtocol(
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
		joinscripturl: () => string,
		startServer = false
	) => {
		this.current = "waiting"

		if (!startServer) {
			this.#launch(joinscripturl())
			return
		}

		const place = this.#deps.place()
		let started: { dedicated: boolean }
		try {
			started = await start({
				id: place.id,
				privateTicket: place.privateTicket,
			})
		} catch {
			this.current = "fail"
			return
		}
		// A self-hosted place has no dedicated server to wait for
		if (!started.dedicated) {
			this.#launch(joinscripturl())
			return
		}

		this.#eventSource?.close()
		const es = new EventSource(`${this.#deps.orbiterURL()}/${place.id}`)
		this.#eventSource = es
		const done = () => {
			es.close()
			if (this.#eventSource === es) this.#eventSource = undefined
		}
		es.addEventListener("message", (e: MessageEvent<string>) => {
			const status = e.data
			if (status === "1") this.current = "starting"
			else if (status === "2") {
				this.current = "ready"
				this.#launch(joinscripturl())
				done()
			} else if (status === "0") {
				this.current = "fail"
				done()
			}
		})
		es.addEventListener("error", () => {
			this.current = "fail"
			done()
		})
	}

	readonly #busy = () =>
		this.current === "waiting" || this.current === "starting"

	/** Starts joining from a Studio/Autopilot button, optionally starting the dedicated server first. We don't want to start a server if the user is just opening Studio to edit the place. */
	beginJoining =
		(joinscripturl: () => string, startServer = false) =>
		() => {
			if (this.#busy()) return Promise.resolve()
			return this.#begin(joinscripturl, startServer)
		}

	/** The main Play button: fetch a join ticket, then start joining. */
	joinPlace = async () => {
		if (this.#busy()) return
		this.current = "waiting"

		const place = this.#deps.place()
		let ticket: string
		try {
			const { ticket: joinTicket } = await join({
				id: place.id,
				privateTicket: place.privateTicket,
			})
			if (!joinTicket) {
				this.current = "fail"
				return
			}
			ticket = joinTicket
		} catch {
			this.current = "fail"
			return
		}

		// JoinScript is my favourite programming language (-i mean scripting language)
		const joinUri =
			this.#deps.scheme() + this.#deps.clientVersion() + ticket
		await this.#begin(() => joinUri, true)
	}

	destroy = () => {
		this.#eventSource?.close()
		clearTimeout(this.#launchTimer)
	}
}
