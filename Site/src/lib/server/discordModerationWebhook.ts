import config from "./config"

export interface ModerationDiscordWebhookPayload {
	action: string
	moderatorUsername?: string
	reason: string
	username: string
	webhookUrl?: string
}

// Discord rejects embeds with a field over 1024 characters or a description over 4096, so a long reason would make the whole webhook fail silently
const clip = (value: string, max: number): string =>
	value.length <= max ? value : `${value.slice(0, max - 1)}…`

export async function sendModerationDiscordWebhook({
	username,
	action,
	reason,
	moderatorUsername = "System",
	webhookUrl = config.Logging.DiscordModerationWebhook,
}: ModerationDiscordWebhookPayload) {
	if (
		!webhookUrl ||
		webhookUrl.includes("123456789012345678/abcdefghijklmnopqrstuvwxyz")
	)
		return

	try {
		const response = await fetch(webhookUrl, {
			body: JSON.stringify({
				embeds: [
					{
						color: 0xf59e0b,
						description: clip(
							`**${username}** was moderated by **${moderatorUsername}**.`,
							4096
						),
						fields: [
							{
								inline: true,
								name: "User Moderated",
								value: clip(username, 1024),
							},
							{
								inline: true,
								name: "Action",
								value: clip(action, 1024),
							},
							{
								inline: false,
								name: "Reason",
								value: clip(reason, 1024),
							},
							{
								inline: true,
								name: "Moderator",
								value: clip(moderatorUsername, 1024),
							},
						],
						timestamp: new Date().toISOString(),
						title: "Moderation action",
					},
				],
			}),
			headers: {
				"Content-Type": "application/json",
			},
			method: "POST",
		})

		if (!response.ok)
			console.error(
				`Failed to send moderation Discord webhook: ${response.status} ${response.statusText}`
			)
	} catch (error) {
		console.error("Failed to send moderation Discord webhook:", error)
	}
}
