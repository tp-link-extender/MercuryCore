// @ts-check
// The 2013 dock exposes synchronous Qt methods through Mariner's CEF bridge.
function attachToolbox() {
	const main = document.querySelector("main")
	if (!main) return
	const modal = main.querySelector("dialog")
	if (!modal) return
	const { account = "" } = main.dataset
	const { scripts: scriptsMessage = "", error: errorMessage = "" } =
		modal.dataset
	if (!account || !scriptsMessage || !errorMessage) return
	const dialog = modal
	const headers = { "x-mercury-studio-version": "2013" }
	/** @typedef {{ target: HTMLElement, x: number, y: number }} Press */
	/** @type {Press | null} */
	let press = null
	let busy = false
	let dragged = false

	/**
	 * @param {string} message
	 * @param {(yes: boolean) => Promise<void>} [answer]
	 */
	function promptUser(message, answer) {
		const text = dialog.querySelector("p")
		if (text) text.textContent = message
		for (const button of dialog.querySelectorAll("button"))
			button.hidden = button.value === "close" ? Boolean(answer) : !answer
		dialog.returnValue = ""
		if (answer)
			dialog.addEventListener(
				"close",
				async () => {
					const choice = dialog.returnValue
					if (choice === "yes" || choice === "no")
						await run(() => answer(choice === "yes"))
				},
				{ once: true }
			)
		dialog.showModal()
	}

	/** @param {() => Promise<void>} action */
	async function run(action) {
		if (busy || dialog.open) return
		busy = true
		try {
			await action()
		} catch {
			promptUser(errorMessage)
		} finally {
			busy = false
			press = null
		}
	}

	/**
	 * @param {unknown} bridge
	 * @returns {bridge is { Insert(url: string): boolean, StartDrag(url: string): void }}
	 */
	const isStudio = bridge =>
		bridge !== null &&
		typeof bridge === "object" &&
		"Insert" in bridge &&
		typeof bridge.Insert === "function" &&
		"StartDrag" in bridge &&
		typeof bridge.StartDrag === "function"

	/**
	 * @param {URL} path
	 * @param {Press} [drag]
	 */
	async function insert(path, drag) {
		const response = await fetch(path, { headers })
		if (!response.ok) throw new Error("Toolbox download failed")
		/** @type {unknown} */
		const result = await response.json()
		if (!result || typeof result !== "object")
			throw new Error("Invalid Toolbox response")
		if ("scripts" in result && result.scripts) {
			const version = "modelVersion" in result && result.modelVersion
			if (
				typeof version !== "string" ||
				!/^[a-f0-9]{64}$/.test(version) ||
				path.searchParams.has("scripts")
			)
				throw new Error("Invalid model confirmation")
			// Answering the dialog ends the drag. Request a fresh ticket for the same model.
			promptUser(scriptsMessage, yes => {
				path.searchParams.set("modelVersion", version)
				path.searchParams.set("scripts", yes ? "enable" : "disable")
				return insert(path)
			})
			return
		}

		const ticket = "downloadTicket" in result && result.downloadTicket
		if (typeof ticket !== "string" || !/^[\w-]{43}$/.test(ticket))
			throw new Error("Invalid Toolbox download ticket")
		const url = new URL("/studio/toolbox/file", location.origin)
		url.searchParams.set("downloadTicket", ticket)
		/** @type {unknown} */
		const studio = Reflect.get(window, "external")
		if (!isStudio(studio)) throw new Error("Missing Studio bridge")
		if (drag) {
			if (press === drag) studio.StartDrag(url.href)
		} else if (!studio.Insert(url.href))
			throw new Error("Studio insertion failed")
	}

	/**
	 * @param {HTMLElement | null} target
	 * @param {Press} [drag]
	 */
	async function act(target, drag) {
		if (busy || dialog.open || !target) return
		const { toolboxId, price, confirm } = target.dataset
		if (!toolboxId || !/^\d{9}$/.test(toolboxId)) return
		const path = new URL(`/studio/toolbox/${toolboxId}`, location.origin)
		path.searchParams.set("account", account)
		if (price === undefined) {
			await run(() => insert(path, drag))
			return
		}

		if (!confirm) return
		promptUser(confirm, async yes => {
			if (!yes) return
			const result = await fetch(path, {
				body: `price=${price}`,
				headers: {
					...headers,
					"content-type": "application/x-www-form-urlencoded",
				},
				method: "POST",
			})
			if (result.status !== 204)
				throw new Error("Toolbox purchase failed")
			location.reload()
		})
	}

	/** @param {MouseEvent} event */
	const targetOf = event => {
		if (!(event.target instanceof Element)) return null
		const target = event.target.closest("[data-toolbox-id]")
		return target instanceof HTMLElement ? target : null
	}

	main.addEventListener("mousedown", event => {
		dragged = false
		const target = targetOf(event)
		if (busy || event.button !== 0 || !target || target.matches("button"))
			return
		press = { target, x: event.clientX, y: event.clientY }
	})
	document.addEventListener("mouseup", () => {
		press = null
	})
	document.addEventListener("mousemove", async event => {
		if (!(event.buttons & 1)) press = null
		if (
			!press ||
			dragged ||
			Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5
		)
			return
		dragged = true
		await act(press.target, press)
	})
	main.addEventListener("click", async event => {
		if (!dragged) await act(targetOf(event))
	})
}

attachToolbox()
