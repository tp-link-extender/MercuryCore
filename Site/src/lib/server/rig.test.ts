import { expect, test } from "bun:test"
import { GET } from "../../routes/(rbxclient)/universes/[id=integer]/game-start-info/+server.ts"

test("2016 universes always use R6", async () => {
	const response = GET()
	expect(response.headers.get("Cache-Control")).toBe("no-store")
	expect(await response.json()).toEqual({ r15Morphing: false })
})
