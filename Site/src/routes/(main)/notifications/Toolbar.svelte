<script lang="ts">
	import { fromAction } from "svelte/attachments"
	import { fade, slide } from "svelte/transition"
	import { notificationPageSize } from "#lib/notificationPageSize.ts"
	import { notificationUrl } from "#lib/notifications.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
	import { enhance } from "$app/forms"
	import type { PageData } from "./$types"
	import { motion } from "./motion.ts"
	import SortSelect from "./SortSelect.svelte"

	let { data, form, selected = $bindable() }: {
		data: PageData
		/** The id of the form that marks the selected notifications. */
		form: string
		selected: string[]
	} = $props()

	const rangeOffset = $derived((data.currentPage - 1) * notificationPageSize)
	const rangeLabel = $derived(resultRange(rangeOffset, data.notificationItems.length, data.resultCount))
	const selectedItems = $derived(
		data.notificationItems.filter(notification => selected.includes(notification.id))
	)
	const allSelected = $derived(
		selectedItems.length > 0 && selectedItems.length === data.notificationItems.length
	)
	// A mixed selection offers both
	const canMarkRead = $derived(selectedItems.some(notification => !notification.read))
	const canMarkUnread = $derived(selectedItems.some(notification => notification.read))

	function selectAll(checked: boolean): void {
		selected = checked ? data.notificationItems.map(notification => notification.id) : []
	}
</script>

<div class="flex min-h-10 flex-wrap items-center justify-between gap-2 pl-3 pr-4">
	{#if data.notificationItems.length > 0}
		<label class="flex cursor-pointer items-center gap-3 text-sm">
			<input
				type="checkbox"
				checked={allSelected}
				indeterminate={selectedItems.length > 0 && !allSelected}
				onchange={event => selectAll(event.currentTarget.checked)}
				class="shrink-0" />
			{#if selectedItems.length > 0}
				{m.account_selected_count({ count: selectedItems.length })}
			{:else}
				<span class="<sm:sr-only">{m.account_select_all_on_page()}</span>
				<span class="sm:hidden" aria-hidden="true">{m.account_all()}</span>
			{/if}
		</label>
	{/if}
	<!-- Both sets of actions share a grid cell, so one can fade out where the other fades in -->
	<div class="ml-auto grid items-center justify-items-end">
		{#if selectedItems.length > 0}
			<form
				id={form}
				class="col-start-1 row-start-1"
				in:fade={{ duration: motion(150), delay: motion(100) }}
				out:fade={{ duration: motion(100) }}
				method="POST"
				action={notificationUrl(data, "markSelected")}
				{@attach fromAction(enhance)}>
				<!-- Padding rather than a horizontal gap, so the spacing slides away with its button -->
				<div class="flex flex-wrap justify-end gap-y-2">
					{#if canMarkRead}
						<div class="whitespace-nowrap pl-2" transition:slide={{ axis: "x", duration: motion(200) }}>
							<button type="submit" name="status" value="read" class="btn btn-sm btn-primary">
								{m.account_mark_selected_read()}
							</button>
						</div>
					{/if}
					{#if canMarkUnread}
						<div class="whitespace-nowrap pl-2" transition:slide={{ axis: "x", duration: motion(200) }}>
							<button type="submit" name="status" value="unread" class={["btn btn-sm", canMarkRead ? "btn-secondary" : "btn-primary"]}>
								{m.account_mark_selected_unread()}
							</button>
						</div>
					{/if}
				</div>
			</form>
		{:else}
			<div
				class="col-start-1 row-start-1 flex flex-wrap items-center justify-end gap-3"
				in:fade={{ duration: motion(150), delay: motion(100) }}
				out:fade={{ duration: motion(100) }}>
				<span class="grey-text text-sm tabular-nums <sm:hidden" aria-live="polite">{data.resultCount ? rangeLabel : ""}</span>
				<div class="md:hidden">
					<span id="sort-label-compact" class="sr-only">{m.account_sort_by()}</span>
					<SortSelect
						id="sort-compact"
						labelledby="sort-label-compact"
						class="w-auto py-1.5 pl-3 pr-9"
						oldestFirst={data.oldestFirst}
						view={data.view} />
				</div>
				{#if data.unreadNotificationCount > 0}
					<form
						method="POST"
						action={notificationUrl(data, "markAll")}
						{@attach fromAction(enhance)}>
						<button type="submit" class="btn btn-sm btn-secondary">
							{m.account_mark_all_read()}
						</button>
					</form>
				{/if}
			</div>
		{/if}
	</div>
</div>
