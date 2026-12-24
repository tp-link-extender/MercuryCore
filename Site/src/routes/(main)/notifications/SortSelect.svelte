<script lang="ts">
	import { onDestroy } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import NoScript from "#components/NoScript.svelte"
	import SelectMenu from "#components/SelectMenu.svelte"
	import YesScript from "#components/YesScript.svelte"
	import { type NotificationView, notificationUrl } from "#lib/notifications.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { SelectState } from "#lib/ui/select.svelte.ts"
	import { goto } from "$app/navigation"

	const {
		id,
		oldestFirst,
		view,
		labelledby,
		class: class_,
	}: {
		id: string
		oldestFirst: boolean
		view: NotificationView
		labelledby: string
		class?: ClassValue
	} = $props()

	const options = Object.freeze(["newest", "oldest"])
	const display = (option: string): string =>
		option === "oldest" ? m.account_oldest_first() : m.account_newest_first()
	const current = (): string => (oldestFirst ? "oldest" : "newest")

	const state = new SelectState({
		disabled: () => false,
		formValue: current,
		label: display,
		onSelect: value => goto(notificationUrl({ oldestFirst: value === "oldest", view })),
		options: () => options,
		selected: current,
	})
	onDestroy(() => state.destroy())
</script>

<NoScript>
	<form class="flex items-center gap-2">
		<input type="hidden" name="view" value={view} />
		<select name="sort" aria-labelledby={labelledby} class={class_} value={current()}>
			{#each options as option}
				<option value={option}>{display(option)}</option>
			{/each}
		</select>
		<noscript><button type="submit" class="btn btn-sm btn-secondary">{m.account_sort_apply()}</button></noscript>
	</form>
</NoScript>
<YesScript>
	<div onfocusout={state.onFocusout}>
		<SelectMenu {state} {options} {display} idPrefix={id} {labelledby} class={class_} />
	</div>
</YesScript>
