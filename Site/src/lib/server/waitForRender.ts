import { renderTask } from "./db/renders.ts"

export const renderTimeout = 60_000

/** Wait for this exact publication so that an older task cannot satisfy the request. */
export async function waitForRender(id: string): Promise<void> {
	const deadline = Date.now() + renderTimeout
	for (
		let delay = 100;
		Date.now() < deadline;
		delay = Math.min(delay * 2, 1000)
	) {
		const task = await renderTask(id)
		if (task?.status === "Completed") return
		if (!task || task.status === "Error") break
		await Bun.sleep(delay)
	}
	throw new Error("Render failed, timed out, or was superseded")
}
