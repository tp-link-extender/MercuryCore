// The 2013 dock exposes synchronous Qt methods through Mariner's CEF bridge.
;(() => {
	const main = document.querySelector("main")
	const dialog = main.querySelector("dialog")
	let busy = false
	let press = null
	let dragged = false

	function promptUser(message, failure = false) {
		dialog.querySelector("p").textContent = message
		dialog.querySelector("[value=no]").hidden = failure
		dialog.querySelector("[value=yes]").hidden = failure
		dialog.querySelector("[value=close]").hidden = !failure
		dialog.returnValue = ""
		dialog.showModal()
		return new Promise(resolve => {
			dialog.onclose = () => resolve(dialog.returnValue)
		})
	}

	async function act(target, drag) {
		if (busy || !target) return
		const { toolboxId, price, confirm } = target.dataset
		if (!/^\d{9}$/.test(toolboxId)) return
		busy = true
		try {
			const path = `/studio/toolbox/${toolboxId}?account=${main.dataset.account}`
			const headers = { "x-mercury-studio-version": "2013" }
			if (price !== undefined) {
				if ((await promptUser(confirm)) !== "yes") return
				headers["content-type"] = "application/x-www-form-urlencoded"
				const result = await fetch(path, {
					body: `price=${price}`,
					headers,
					method: "POST",
				})
				if (result.status !== 204) throw new Error()
				location.reload()
				return
			}

			const response = await fetch(path, { headers })
			if (!response.ok) throw new Error()
			const { downloadTicket, scripts } = await response.json()
			if (!/^[\w-]{43}$/.test(downloadTicket)) throw new Error()
			const url = new URL("/studio/toolbox/file", location.origin)
			url.searchParams.set("downloadTicket", downloadTicket)
			if (scripts) {
				// Answering a modal ends the mouse gesture. Use normal insertion after consent.
				const answer = await promptUser(dialog.dataset.scripts)
				if (!answer) return
				if (answer === "yes") url.searchParams.set("scripts", "enable")
			}
			if (drag && !scripts) {
				if (press === drag) window.external.StartDrag(url.href)
			} else if (!window.external.Insert(url.href)) throw new Error()
		} catch {
			await promptUser(dialog.dataset.error, true)
		} finally {
			busy = false
			press = null
		}
	}

	main.addEventListener("mousedown", event => {
		dragged = false
		const target = event.target.closest("[data-toolbox-id]")
		if (busy || event.button !== 0 || !target || target.matches("button"))
			return
		press = { target, x: event.clientX, y: event.clientY }
	})
	document.addEventListener("mouseup", () => {
		press = null
	})
	document.addEventListener("mousemove", event => {
		if (!(event.buttons & 1)) press = null
		if (
			!press ||
			dragged ||
			Math.hypot(event.clientX - press.x, event.clientY - press.y) < 5
		)
			return
		dragged = true
		act(press.target, press)
	})
	main.addEventListener("click", event => {
		if (!dragged) act(event.target.closest("[data-toolbox-id]"))
	})
})()
