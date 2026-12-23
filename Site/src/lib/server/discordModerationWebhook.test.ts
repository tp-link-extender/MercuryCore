import { afterEach, describe, expect, spyOn, test } from "bun:test"
import { sendModerationDiscordWebhook } from "./discordModerationWebhook"

const realFetch = globalThis.fetch

afterEach(() => {
	globalThis.fetch = realFetch
})

type FetchStub = (
	input: RequestInfo | URL,
	init?: RequestInit
) => Promise<Response>

const replaceFetch = (replacement: FetchStub) => {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Bun's fetch type also carries preconnect, which a stub doesn't need
	globalThis.fetch = replacement as typeof fetch
}

const isObject = (value: unknown): value is { [_: string]: unknown } =>
	typeof value === "object" && value !== null

describe("sendModerationDiscordWebhook", () => {
	test("does nothing without a webhook URL", async () => {
		let called = false

		replaceFetch(() => {
			called = true
			return Promise.resolve(new Response(null, { status: 204 }))
		})

		await sendModerationDiscordWebhook({
			action: "Ban",
			reason: "Reason",
			username: "user",
			webhookUrl: "",
		})

		expect(called).toBe(false)
	})

	test("does nothing with the example webhook URL", async () => {
		let called = false

		replaceFetch(() => {
			called = true
			return Promise.resolve(new Response(null, { status: 204 }))
		})

		await sendModerationDiscordWebhook({
			action: "Ban",
			reason: "Reason",
			username: "user",
			webhookUrl:
				"https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz",
		})

		expect(called).toBe(false)
	})

	test("posts the moderation action to the webhook", async () => {
		let calledUrl = ""
		let calledBody = ""
		let calledInit: RequestInit | undefined

		replaceFetch((input, init) => {
			calledUrl =
				input instanceof URL
					? input.href
					: typeof input === "string"
						? input
						: input.url
			calledInit = init
			if (typeof init?.body === "string") calledBody = init.body

			return Promise.resolve(new Response(null, { status: 204 }))
		})

		await sendModerationDiscordWebhook({
			action: "Warning",
			moderatorUsername: "admin",
			reason: "Spam",
			username: "user",
			webhookUrl: "https://discord.test/webhook",
		})

		expect(calledUrl).toBe("https://discord.test/webhook")
		expect(calledInit?.method).toBe("POST")
		expect(calledInit?.headers).toEqual({
			"Content-Type": "application/json",
		})

		const payload: unknown = JSON.parse(calledBody)
		if (!isObject(payload) || !Array.isArray(payload.embeds))
			throw new Error("expected embeds in the webhook payload")

		const embeds: unknown[] = payload.embeds
		const [embed] = embeds
		if (!isObject(embed) || !Array.isArray(embed.fields))
			throw new Error("expected fields in the embed")
		const fields: unknown[] = embed.fields
		expect(embed.title).toBe("Moderation action")
		expect(embed.description).toBe("**user** was moderated by **admin**.")
		expect(fields).toContainEqual({
			inline: true,
			name: "Action",
			value: "Warning",
		})
		expect(fields).toContainEqual({
			inline: false,
			name: "Reason",
			value: "Spam",
		})
	})

	test.each(["stalled", "refused"])(
		"a %s connection is logged without the webhook URL",
		async kind => {
			const server = Bun.serve({
				fetch: async () => {
					await Bun.sleep(1000)
					return new Response()
				},
				hostname: "127.0.0.1",
				port: 0,
			})
			const webhookUrl = `${server.url.href}api/webhooks/1/secret`
			if (kind === "refused") await server.stop(true)
			const log = spyOn(console, "error").mockImplementation(() => {})
			try {
				await sendModerationDiscordWebhook({
					action: "Ban",
					reason: "Reason",
					timeoutMs: 50,
					username: "user",
					webhookUrl,
				})
				expect(log).toHaveBeenCalledTimes(1)
				expect(Bun.inspect(log.mock.calls)).not.toContain("secret")
				expect(log.mock.calls[0]).toContain(
					kind === "stalled" ? "TimeoutError" : "ECONNREFUSED"
				)
			} finally {
				log.mockRestore()
				await server.stop(true)
			}
		}
	)

	test("clips a long reason to Discord's field limit", async () => {
		let calledBody = ""

		replaceFetch((_input, init) => {
			if (typeof init?.body === "string") calledBody = init.body

			return Promise.resolve(new Response(null, { status: 204 }))
		})

		await sendModerationDiscordWebhook({
			action: "Ban",
			reason: "x".repeat(5000),
			username: "user",
			webhookUrl: "https://discord.test/webhook",
		})

		const payload: unknown = JSON.parse(calledBody)
		if (!isObject(payload) || !Array.isArray(payload.embeds))
			throw new Error("expected embeds in the webhook payload")
		const embeds: unknown[] = payload.embeds
		const [embed] = embeds
		if (!isObject(embed) || !Array.isArray(embed.fields))
			throw new Error("expected fields in the embed")
		const fields: unknown[] = embed.fields
		const reason = fields.find(
			(field: unknown) => isObject(field) && field.name === "Reason"
		)
		if (!isObject(reason) || typeof reason.value !== "string")
			throw new Error("expected a Reason field")
		expect(reason.value.length).toBe(1024)
	})
})
