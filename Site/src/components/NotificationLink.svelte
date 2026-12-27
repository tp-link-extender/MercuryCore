<script lang="ts">
	import { fromAction } from "svelte/attachments"
	import { enhance } from "$app/forms"

	const {
		notification,
		preview = false,
		action = "/notifications?/open",
		class: class_ = "",
	}: {
		notification: { id: string; link?: string; note: string; read: boolean }
		preview?: boolean
		action?: string
		class?: string
	} = $props()
</script>

{#if !notification.read}
	<form method="POST" {action} {@attach fromAction(enhance)}>
		<input type="hidden" name="notification" value={notification.id} />
		<button
			class={["w-full cursor-pointer border-0 bg-transparent p-0 text-start text-base", class_]}
			type="submit">
			<span class={{ preview }}>{notification.note}</span>
		</button>
	</form>
{:else if notification.link}
	<a href={notification.link} class={class_}>{notification.note}</a>
{:else}
	<span class={class_}>{notification.note}</span>
{/if}

<style>
	/* An unread notification is a button, so it doesn't get the hover colour of a link */
	span {
		transition: 0.2s color;
	}
	button {
		transition: 0.2s text-decoration-color;
	}
	/* the button draws the underline, in its own colour rather than that of the text inside it */
	button:hover {
		text-decoration-color: var(--grey-text);
	}
	button:hover span {
		color: var(--grey-text);
	}

	.preview {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
</style>
