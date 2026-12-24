<script lang="ts">
	
	import { onMount } from "svelte"
import { fromAction } from "svelte/attachments"
	import Dropdown from "#components/Dropdown.svelte"
	import Head from "#components/Head.svelte"
	import LocalDate from "#components/LocalDate.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import NotificationLink from "#components/NotificationLink.svelte"
	import Pagination from "#components/Pagination.svelte"
	import Tab from "#components/Tab.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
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
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
	import { enhance } from "$app/forms"
	import { afterNavigate } from "$app/navigation"

	const { data } = $props()
	const tabs = ["All", "Unread"]
	let filterTabs = $derived(
		linkedTabData(data.url, tabs, data.unreadOnly ? "Unread" : "All")
	)
	const tabLabels: { [_: string]: () => string } = Object.freeze({
		All: m.account_all,
		Unread: m.account_unread
	})
	const selectionLabels: { [_: string]: () => string } = Object.freeze({
		All: m.account_all,
		None: m.account_none,
		Read: m.account_read,
		Select: m.account_select,
		Unread: m.account_unread
	})
	const filterHref = (tab: string): string =>
		notificationUrl({ oldestFirst: data.oldestFirst, unreadOnly: tab === "Unread" })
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
			{ notifications: [], start: startOfDay(0), title: m.account_today() },
			{ notifications: [], start: startOfDay(1), title: m.account_yesterday() },
			{ notifications: [], start: startOfDay(7), title: m.account_last_week() },
			{ notifications: [], start: startOfDay(30), title: m.account_last_month() },
		]
		const older: DateGroup = { notifications: [], start: Number.NEGATIVE_INFINITY, title: m.account_long_ago() }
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
		{ label: m.account_newest_first(), oldestFirst: false },
		{ label: m.account_oldest_first(), oldestFirst: true },
	]
	const sortLabel = $derived(data.oldestFirst ? sortOptions[1].label : sortOptions[0].label)

	const rangeOffset = $derived((data.currentPage - 1) * notificationPageSize)
	const rangeLabel = $derived(resultRange(rangeOffset, data.notificationItems.length, data.resultCount))
	let selected = $state<string[]>([])
	const selectedItems = $derived(
		data.notificationItems.filter(notification => selected.includes(notification.id))
	)
	const allSelected = $derived(selectedItems.length === data.notificationItems.length)
	const selectedStatus = $derived(selectedItems.some(notification => !notification.read) ? "read" : "unread")
	const currentSelection = $derived(selectionLabels[selectionLabel(data.notificationItems, selectedItems)]())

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

<Head name={data.siteName} title={m.nav_notifications()} />

<h1 class="ctnr">{m.account_notifications_heading({ count: data.unreadNotificationCount })}</h1>

<div class="ctnr flex flex-col gap-4 pt-8">
	<div class="flex flex-wrap items-center justify-between gap-2 p-2">
		<TabNav bind:tabData={filterTabs} hrefForTab={filterHref} ariaLabel={m.account_filter_notifications()} labelForTab={tab => tabLabels[tab]()} compact>
			{#snippet tabSuffix(tab)}
				{#if tab === "Unread"}
					<NotificationBadge count={data.unreadNotificationCount} />
					<span class="sr-only">{m.account_unread_count({ count: data.unreadNotificationCount })}</span>
				{/if}
			{/snippet}
		</TabNav>
		<div class="flex flex-wrap items-center justify-end gap-2">
			{#if data.notificationItems.length > 0}
				<Dropdown align="start">
					{#snippet trigger({ expanded, toggle })}
						<span class="flex items-center gap-2 px-1 py-1.5">
							<input
								type="checkbox"
								checked={allSelected}
								indeterminate={selectedItems.length > 0 && !allSelected}
								onchange={event => selectNotifications(event.currentTarget.checked ? "All" : "None")}
								aria-label={m.account_select_all_page()}
								class="size-4 shrink-0 cursor-pointer" />
							<button
								type="button"
								class="light-text cursor-pointer border-0 bg-transparent p-0 text-sm"
								aria-label={m.account_selection_options({ selection: currentSelection })}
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
									onclick={() => selectNotifications(option)}>{selectionLabels[option]()}</button>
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
					{@attach fromAction(enhance)}>
					<input type="hidden" name="status" value={selectedStatus} />
					<button type="submit" class="mark-read-link">
						{selectedStatus === "read" ? m.account_mark_selected_read() : m.account_mark_selected_unread()}
					</button>
				</form>
			{/if}
			<form
				method="POST"
				action={notificationUrl(data, "markAll")}
				{@attach fromAction(enhance)}>
				<button type="submit" class="mark-read-link" disabled={data.unreadNotificationCount === 0}>
					{m.account_mark_all_read()}
				</button>
			</form>
		</div>
	</div>

	{#each tabs as tab (tab)}
		<Tab bind:tabData={filterTabs} linked class="flex flex-col gap-4">
			{@render notificationPanel()}
		</Tab>
	{/each}
</div>

{#snippet notificationPanel()}
	<div class="flex items-center justify-between gap-3 px-2">
		<Dropdown align="start">
			{#snippet trigger({ expanded, toggle })}
				<button
					type="button"
					class="light-text cursor-pointer border-0 bg-transparent px-1 py-1.5 text-sm"
					aria-label={m.account_sort_notifications({ sort: sortLabel })}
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
						aria-label={m.account_select_all_in({ group: group.title })}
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
						aria-label={m.account_select_notification({ note: notification.note })}
						class="size-4 self-center shrink-0 cursor-pointer" />
					<div class="min-w-0 flex flex-1 flex-col gap-4">
						<div class="flex flex-wrap items-center justify-between gap-3">
							<div class="flex items-center gap-3">
								<User
									user={notification.sender}
									size="3rem"
									bg="background" />
								<h3 class="text-base">
									{notificationNotes[notification.type]?.() ?? notification.type}
								</h3>
							</div>
							<LocalDate date={notification.created} withTime class="grey-text text-sm" />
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
		<h2 class="pt-12 text-center">
			{data.unreadOnly ? m.account_no_unread_notifications() : m.account_no_notifications()}
		</h2>
	{/each}
	{#if data.pages > 1}
		<Pagination totalPages={data.pages} />
	{/if}
{/snippet}

<style>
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

	.notification-card {
		flex-direction: row;
	}
</style>
