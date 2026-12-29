import { expect, test } from "bun:test"
import {
	friendProof,
	previewAccount,
	previewFor,
	validCommand,
} from "./gameFriends"

const key = "test-key-for-joins-only-123456"
const send = {
	action: "send",
	placeId: 1,
	proof: friendProof("alice", key),
	serverTicket: "run",
	target: "bob",
	ticket: "alice",
	version: "-",
}

test("actions use a private join proof and an explicit relationship version", () => {
	expect(validCommand(send, key)).toBe(true)
	for (const changed of [
		{ ticket: "eve" },
		{ target: "alice" },
		{ proof: "" },
		{ action: "request" },
		{ action: "remove" },
		{ action: "accept" },
		{ action: "unfriend" },
		{ version: "edge" },
	])
		expect(validCommand({ ...send, ...changed }, key)).toBe(false)
	expect(
		validCommand({ ...send, action: "accept", version: "edge" }, key)
	).toBe(true)
	expect(validCommand(send, "")).toBe(false)
})

test("preview references expire without a username or presence lookup", () => {
	const handle = previewFor("alice", 0)
	expect(previewAccount("alice", 1)).toBeUndefined()
	expect(previewAccount(handle, 1)).toBe("alice")
	expect(previewFor("alice", 100)).toBe(handle)
	expect(previewFor("bob", 100)).not.toBe(handle)
	expect(previewAccount(handle, 300001)).toBeUndefined()
})
