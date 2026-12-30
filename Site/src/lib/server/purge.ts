interface PurgeActions {
	drain(): Promise<{ ok: boolean }>
	list(): Promise<
		{ ok: true; value: [number, { status?: number }][] } | { ok: false }
	>
	release(token: string): Promise<void>
	remove(token: string): Promise<boolean>
	reserve(): Promise<string | undefined>
	stillOwns(): Promise<boolean>
}

// Only a verified drain permits deletion. A server list alone cannot account for in-flight starts.
export async function purgePlace(
	{
		isOwner,
		placeId,
		place,
	}: { isOwner: boolean; placeId: number; place: { name: string } },
	confirmation: string,
	actions: PurgeActions
): Promise<"forbidden" | "mismatch" | "failed" | "shutdown" | "success"> {
	if (!isOwner) return "forbidden"
	if (!confirmation.trim() || confirmation !== place.name) return "mismatch"
	const token = await actions.reserve()
	if (!token) return "failed"
	let committed = false
	try {
		if (!(await actions.drain()).ok) return "shutdown"
		const servers = await actions.list()
		if (!servers.ok || !Array.isArray(servers.value)) return "shutdown"
		for (const server of servers.value)
			if (
				!Array.isArray(server) ||
				!Number.isSafeInteger(server[0]) ||
				(server[0] === placeId && server[1]?.status !== 0)
			)
				return "shutdown"

		if (!(await actions.stillOwns())) return "forbidden"
		committed = await actions.remove(token)
		return committed ? "success" : "failed"
	} finally {
		if (!committed) await actions.release(token)
	}
}
