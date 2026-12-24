<script lang="ts">
	import Head from "#components/Head.svelte"
	import { formatDateTime } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { reactivateForm } from "./reactivate.remote"

	const { data } = $props()

	const moderationAction: { [_: string]: string } = {
		Ban: "Ban",
		Termination: "Termination", 
		Warning: "Warning"
	}
	let actionType = $derived(moderationAction[data.type])

	const title = $derived.by(() => {
		if (actionType === "Ban") return m.public_moderation_title_ban()
		if (actionType === "Termination")
			return m.public_moderation_title_termination()
		if (actionType === "Warning") return m.public_moderation_title_warning()
	})

	const days = (count: number): string =>
		count === 1
			? m.public_moderation_days_one({ count })
			: m.public_moderation_days_other({ count })
	const hours = (count: number): string =>
		count === 1
			? m.public_moderation_hours_one({ count })
			: m.public_moderation_hours_other({ count })
	const minutes = (count: number): string =>
		count === 1
			? m.public_moderation_minutes_one({ count })
			: m.public_moderation_minutes_other({ count })

	function formatDateDiff(date: number): string {
		const millisDiff = Math.round(date - Date.now())
		if (millisDiff < 0) return minutes(0) // lmao

		const daysDiff = Math.floor(millisDiff / 86400e3)
		if (daysDiff >= 1) return days(daysDiff)

		const hoursDiff = Math.floor(millisDiff / 3600e3)
		const minsDiff = Math.floor((millisDiff % 3600e3) / 60e3)
		const mins = minutes(minsDiff)
		if (hoursDiff < 1) return mins
		return m.public_moderation_hours_minutes({
			hours: hours(hoursDiff),
			minutes: mins
		})
	}
</script>

<Head name={data.siteName} {title} />

<div class="ctnr pt-8">
	<div class="card">
		<div class="light-text p-4">
			<h1 class="pb-6">
				{actionType === "Ban"
					? m.public_moderation_banned_for({
							duration: formatDateDiff(
								new Date(data.timeEnds).getTime()
							)
						})
					: title}
			</h1>

			<p>
				{m.public_moderation_violation({ siteName: data.siteName })}
			</p>

			<p>
				{m.public_moderation_reviewed()} <b>{formatDateTime(data.time)}</b>
			</p>

			<p>
				{m.public_moderation_note()} <b>{data.note}</b>
			</p>

			{#if actionType === "Warning"}
				<p class="pb-10">
					{m.public_moderation_follow_terms({ siteName: data.siteName })}
				</p>
				<p>
					{m.public_moderation_reactivate_warning()}
				</p>
				<form {...reactivateForm}>
					<button class={["btn btn-primary"]}>{m.public_moderation_reactivate()}</button>
				</form>
			{:else if actionType === "Ban"}
				{const ended = $derived(new Date(data.timeEnds).getTime() < Date.now())}
				<p class="pb-10">
					{m.public_moderation_follow_terms({ siteName: data.siteName })}
				</p>
				<p>
					{m.public_moderation_reactivate_ban({
						duration: formatDateDiff(new Date(data.timeEnds).getTime())
					})}
				</p>
				<form {...reactivateForm}>
					<button
						class={[
							"btn btn-primary",
							{ "pointer-events-none": !ended }
						]}
						disabled={!ended}>
						{m.public_moderation_reactivate()}
					</button>
				</form>
			{:else}
				<p>{m.public_moderation_no_reactivate()}</p>
			{/if}
		</div>
	</div>
</div>
