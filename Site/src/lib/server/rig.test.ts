import { expect, test } from "bun:test"
import { GET } from "../../routes/(rbxclient)/universes/[id=integer]/game-start-info/+server.ts"
import { r15TestUsername } from "./rig.ts"

test("hosted places get the same single R15 tester", () => {
	expect(r15TestUsername(1)).toBe("taskmanager")
	expect(r15TestUsername(123456789)).toBe("taskmanager")
	expect(r15TestUsername(0)).toBe("")
	expect(r15TestUsername(-1)).toBe("")
})

test("the 2016 universe stays R6 during the account test", async () => {
	const response = GET()
	expect(response.headers.get("Cache-Control")).toBe("no-store")
	expect(await response.json()).toEqual({ r15Morphing: false })
})
