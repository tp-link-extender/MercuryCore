<script lang="ts">
	import Time from "#components/Time.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	const { data }: { data: PageData } = $props()
	const moderation = $derived(data.moderation)
	const moderationAlert = $derived.by(() => {
		if (!moderation) return []

		// Keep the translated markup separate from moderator-supplied text so Svelte can render all values safely.
		const placeholders = { moderator: "{moderator}" }
		const banMessage =
			new Date(moderation.timeEnds).getTime() > Date.now()
				? m.profile_moderation_ban
				: m.profile_moderation_ban_ended
		const message =
			moderation.type === "Ban"
				? banMessage({ ...placeholders, date: "{date}" })
				: moderation.type === "Termination"
					? m.profile_moderation_termination(placeholders)
					: m.profile_moderation_warning(placeholders)
		const values: { [_: string]: string } = {
			"{moderator}": moderation.moderator
		}
		return message.split(/<\/?strong>/).map((part, index) => ({
			bold: index % 2 === 1,
			endDate: part === "{date}" && moderation.type === "Ban" ? moderation.timeEnds : undefined,
			moderator: part === "{moderator}",
			text: Object.hasOwn(values, part) ? values[part] : part
		}))
	})
</script>

{#if moderation}
	<div class="pb-4">
		<div class="alert alert-red break-words text-white" role="alert">
			{#each moderationAlert as part}
				{#if part.bold}
					<strong class="underline decoration-dotted decoration-gray-400 decoration-1 underline-offset-3">{#if part.moderator}<a href="/user/{encodeURIComponent(part.text)}" class="text-white no-underline">{part.text}</a>{:else if part.endDate}<Time date={part.endDate} />{:else}{part.text}{/if}</strong>
				{:else}{part.text}{/if}
			{/each}
			{" "}<button
				type="button"
				class="text-white no-underline cursor-pointer bg-transparent border-0 p-0"
				style="font: inherit; font-weight: bold"
				popovertarget="moderation-reason">
				{m.profile_moderation_see_reason()}
			</button>
		</div>
	</div>
	{#key data.username}
		<div
			id="moderation-reason"
			class="light-text p-4 max-w-120"
			popover="auto"
			role="dialog"
			aria-labelledby="moderation-reason-title">
			<h2 id="moderation-reason-title" class="text-xl font-bold pb-4">
				{m.profile_moderation_reason_title({ username: data.username })}
			</h2>
			<p class="whitespace-pre-wrap break-words mb-0">{moderation.note}</p>
		</div>
	{/key}
{/if}
