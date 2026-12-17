<script lang="ts">
	import { onMount } from "svelte"
	import Dropdown from "#components/Dropdown.svelte"
	import Head from "#components/Head.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import NotificationLink from "#components/NotificationLink.svelte"
	import Pagination from "#components/Pagination.svelte"
	import User from "#components/User.svelte"
	import { notificationPageSize } from "#lib/notificationPageSize.ts"
	import {
		notificationNotes,
		notificationSelection,
		notificationUrl,
		type SelectionOption,
		selectionLabel,
		selectionOptions,
	} from "#lib/notifications.ts"
	import { enhance } from "$app/forms"
	import { afterNavigate } from "$app/navigation"

	const { data } = $props()
	type NotificationItem = (typeof data.notificationItems)[number]

	interface DateGroup {
		notifications: NotificationItem[]
		start: number
		title: string
	}

	function groupNotifications(items: NotificationItem[], now: Date, local: boolean): DateGroup[] {
		const startOfDay = (daysAgo: number): number => local
			? new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime()
			: Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo)
		const groups: DateGroup[] = [
			{ notifications: [], start: startOfDay(0), title: "Today" },
			{ notifications: [], start: startOfDay(1), title: "Yesterday" },
			{ notifications: [], start: startOfDay(7), title: "Last week" },
			{ notifications: [], start: startOfDay(30), title: "Last month" },
		]
		const older: DateGroup = { notifications: [], start: Number.NEGATIVE_INFINITY, title: "A long time ago" }
		for (const item of items) {
			const group = groups.find(({ start }) => item.created.getTime() >= start) ?? older
			group.notifications.push(item)
		}
		return [...groups, older].filter(group => group.notifications.length > 0)
	}

	// Use UTC until hydration so the server and browser agree on the initial groups.
	let localTime = $state(false)
	const dateGroups = $derived.by(() => {
		const groups = groupNotifications(data.notificationItems, data.now, localTime)
		return data.oldestFirst ? groups.toReversed() : groups
	})
	onMount(() => {
		localTime = true
	})

	const sortOptions = [
		{ label: "Newest first", oldestFirst: false },
		{ label: "Oldest first", oldestFirst: true },
	]
	const sortLabel = $derived(data.oldestFirst ? sortOptions[1].label : sortOptions[0].label)

	const numberFormat = new Intl.NumberFormat("en-GB")
	const rangeOffset = $derived((data.currentPage - 1) * notificationPageSize)
	const rangeLabel = $derived(data.notificationItems.length > 0
		? `${numberFormat.format(rangeOffset + 1)}-${numberFormat.format(rangeOffset + data.notificationItems.length)} of ${numberFormat.format(data.resultCount)}`
		: `0 of ${numberFormat.format(data.resultCount)}`
	)
	let selected = $state<string[]>([])
	const selectedItems = $derived(
		data.notificationItems.filter(notification => selected.includes(notification.id))
	)
	const allSelected = $derived(selectedItems.length === data.notificationItems.length)
	const selectedStatus = $derived(selectedItems.some(notification => !notification.read) ? "read" : "unread")
	const currentSelection = $derived(selectionLabel(data.notificationItems, selectedItems))

	function selectNotifications(option: SelectionOption): void {
		selected = notificationSelection(data.notificationItems, option)
	}

	function selectGroup(ids: string[], checked: boolean): void {
		selected = checked
			? [...new Set([...selected, ...ids])]
			: selected.filter(id => !ids.includes(id))
	}

	afterNavigate(() => selectNotifications("None"))
</script>

<Head name={data.siteName} title="Notifications" />

<h1 class="text-center">Notifications ({data.unreadNotificationCount})</h1>

<div class="ctnr max-w-200 flex flex-col gap-4 pt-8">
	<div class="flex flex-wrap items-center justify-between gap-2 p-2">
		<div class="flex gap-1" role="group" aria-label="Filter notifications">
			<a
				href={notificationUrl({ unreadOnly: false, oldestFirst: data.oldestFirst })}
				aria-current={!data.unreadOnly ? "page" : undefined}
				class="filter-tab light-text rounded-2 px-3 py-1 no-underline">
				All
			</a>
			<a
				href={notificationUrl({ unreadOnly: true, oldestFirst: data.oldestFirst })}
				aria-current={data.unreadOnly ? "page" : undefined}
				aria-label="Unread ({data.unreadNotificationCount})"
				class="filter-tab light-text flex items-center gap-2 rounded-2 px-3 py-1 no-underline">
				Unread
				<NotificationBadge count={data.unreadNotificationCount} />
			</a>
		</div>
		<div class="flex flex-wrap items-center justify-end gap-2">
			{#if data.notificationItems.length > 0}
				<Dropdown class="notification-dropdown">
					{#snippet trigger({ expanded, toggle })}
						<span class="flex items-center gap-2 px-1 py-1.5">
							<input
								type="checkbox"
								checked={allSelected}
								indeterminate={selectedItems.length > 0 && !allSelected}
								onchange={event => selectNotifications(event.currentTarget.checked ? "All" : "None")}
								aria-label="Select all notifications on this page"
								class="size-4 shrink-0 cursor-pointer" />
							<button
								type="button"
								class="light-text cursor-pointer border-0 bg-transparent p-0 text-sm"
								aria-label="Notification selection options ({currentSelection})"
								aria-controls="notification-selection-options"
								aria-expanded={expanded}
								onclick={toggle}>
								{currentSelection}
							</button>
						</span>
					{/snippet}
					<ul id="notification-selection-options" class="rounded-3 p-2">
						{#each selectionOptions as option (option)}
							<li>
								<button
									type="button"
									class="btn light-text px-3 py-1.5"
									onclick={() => selectNotifications(option)}>{option}</button>
							</li>
						{/each}
					</ul>
				</Dropdown>
			{/if}
			{#if selectedItems.length > 0}
				<form
					id="mark-selected-notifications"
					method="POST"
					action={notificationUrl(data, "markSelected")}
					use:enhance>
					<input type="hidden" name="status" value={selectedStatus} />
					<button type="submit" class="mark-read-link">
						Mark selected as {selectedStatus}
					</button>
				</form>
			{/if}
			<form
				method="POST"
				action={notificationUrl(data, "markAll")}
				use:enhance>
				<button type="submit" class="mark-read-link" disabled={data.unreadNotificationCount === 0}>
					Mark all as read
				</button>
			</form>
		</div>
	</div>

	<div class="flex items-center justify-between gap-3 px-2">
		<Dropdown class="notification-dropdown">
			{#snippet trigger({ expanded, toggle })}
				<button
					type="button"
					class="light-text cursor-pointer border-0 bg-transparent px-1 py-1.5 text-sm"
					aria-label="Sort notifications ({sortLabel})"
					aria-controls="notification-sort-options"
					aria-expanded={expanded}
					onclick={toggle}>
					{sortLabel}
				</button>
			{/snippet}
			<ul id="notification-sort-options" class="rounded-3 p-2">
				{#each sortOptions as { label, oldestFirst } (label)}
					<li>
						<a
							href={notificationUrl({ unreadOnly: data.unreadOnly, oldestFirst })}
							aria-current={data.oldestFirst === oldestFirst ? "page" : undefined}
							class="btn light-text px-3 py-1.5">{label}</a>
					</li>
				{/each}
			</ul>
		</Dropdown>
		<div class="grey-text shrink-0 text-sm tabular-nums" aria-live="polite">
			{rangeLabel}
		</div>
	</div>

	{#each dateGroups as group (group.title)}
		{const groupIds = $derived(group.notifications.map(notification => notification.id))}
		{const groupSelectedCount = $derived(groupIds.filter(id => selected.includes(id)).length)}
		{const groupAllSelected = $derived(groupSelectedCount === groupIds.length)}
		<section class="flex flex-col gap-4">
			<h2 class="text-lg">
				<label class="flex w-fit cursor-pointer items-center gap-3">
					<input
						type="checkbox"
						checked={groupAllSelected}
						indeterminate={groupSelectedCount > 0 && !groupAllSelected}
						onchange={event => selectGroup(groupIds, event.currentTarget.checked)}
						aria-label="Select all in {group.title}"
						class="size-4 shrink-0 cursor-pointer" />
					{group.title}
				</label>
			</h2>
			{#each group.notifications as notification (notification.id)}
				<div class={["card notification-card items-start gap-3 p-4", { "bg-darker": notification.read }]}>
					<input
						type="checkbox"
						name="notification"
						form="mark-selected-notifications"
						value={notification.id}
						bind:group={selected}
						aria-label="Select {notification.note}"
						class="size-4 self-center shrink-0 cursor-pointer" />
					<div class="min-w-0 flex flex-1 flex-col gap-4">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<div class="flex items-center gap-3">
								<User
									user={notification.sender}
									size="3rem"
									bg="background" />
								<h3 class="text-base">
									{notificationNotes[notification.type] ?? notification.type}
								</h3>
							</div>
							<time datetime={notification.created.toISOString()} class="grey-text text-sm">
								{notification.created.toLocaleString(undefined, localTime ? undefined : { timeZone: "UTC" })}
							</time>
						</div>
						<NotificationLink
							{notification}
							action={notificationUrl(data, "open")}
							class="light-text break-words underline" />
					</div>
				</div>
			{/each}
		</section>
	{:else}
		<h2 class="pt-8 text-center">
			{data.unreadOnly ? "No unread notifications." : "No notifications yet."}
		</h2>
	{/each}
	{#if data.pages > 1}
		<Pagination totalPages={data.pages} />
	{/if}
</div>

<style>
	.filter-tab {
		position: relative;
		transition: background-color 0.2s;
	}

	.filter-tab:is(:hover, :focus-visible) {
		background-color: hsla(var(--hue), 100%, 60%, 0.5);
	}

	.filter-tab[aria-current="page"]::after {
		position: absolute;
		inset-inline: 0;
		inset-block-end: -0.375rem;
		block-size: 2px;
		background-color: white;
		content: "";
	}

	.mark-read-link {
		padding: 0.375rem 0.25rem;
		border: 0;
		background: transparent;
		color: hsl(var(--hue) 100% 66%);
		font-size: 0.875rem;
	}

	.mark-read-link:hover:not(:disabled) {
		color: var(--mainaccent);
		cursor: pointer;
	}

	:global(.notification-dropdown > .dropdown-content) {
		inset-inline: 0 auto;
		padding-inline-start: 0;
	}

	.notification-card {
		flex-direction: row;
	}
</style>
