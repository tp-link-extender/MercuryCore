<script lang="ts">
	import { enhance } from "$app/forms"

	const {
		notification,
		action = "/notifications?/open",
		class: class_ = "",
	}: {
		notification: { id: string; link?: string; note: string; read: boolean }
		action?: string
		class?: string
	} = $props()
</script>

{#if !notification.read}
	<form method="POST" {action} use:enhance>
		<input type="hidden" name="notification" value={notification.id} />
		<button
			class={["w-full cursor-pointer border-0 bg-transparent p-0 text-start text-base", class_]}
			type="submit">{notification.note}</button>
	</form>
{:else if notification.link}
	<a href={notification.link} class={class_}>{notification.note}</a>
{:else}
	<span class={class_}>{notification.note}</span>
{/if}
