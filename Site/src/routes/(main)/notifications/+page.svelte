<script lang="ts">
	import { onMount } from "svelte"
	import { flip } from "svelte/animate"
	import { fromAction } from "svelte/attachments"
	import { prefersReducedMotion } from "svelte/motion"
	import { fade, slide } from "svelte/transition"
	import Head from "#components/Head.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import NotificationLink from "#components/NotificationLink.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { notificationPageSize } from "#lib/notificationPageSize.ts"
	import {
		type NotificationView,
		notificationNotes,
		notificationUrl,
		notificationViews,
	} from "#lib/notifications.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
	import { enhance } from "$app/forms"
	import { afterNavigate } from "$app/navigation"
	import SortSelect from "./SortSelect.svelte"

	const { data } = $props()

	const viewLabels: { [_: string]: () => string } = Object.freeze({
		all: m.account_all,
		followers: m.account_followers,
		requests: m.account_friend_requests,
		unread: m.account_unread,
	})
	let viewTabs = $derived(
		linkedTabData(data.url, [...notificationViews], data.view, "view")
	)
	const viewHref = (view: string): string =>
		notificationUrl({ oldestFirst: data.oldestFirst, view: view as NotificationView })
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
	// When the old and new lists share no notifications, nothing has anywhere to slide to, so a new generation replaces the whole list. Fading it as one keeps the old one in place, where separate rows would be moved off screen
	let generation = 0
	let shown: string[] = []
	const list = $derived.by(() => {
		const ids = data.notificationItems.map(notification => notification.id)
		if (!ids.some(id => shown.includes(id))) generation++
		shown = ids
		return {
			entries: dateGroups.flatMap(group => [
				{ key: `group ${group.title}`, notifications: group.notifications, title: group.title },
				...group.notifications.map(notification => ({ key: notification.id, notification })),
			]),
			generation,
		}
	})
	onMount(() => {
		localTime = true
	})

	const rangeOffset = $derived((data.currentPage - 1) * notificationPageSize)
	const rangeLabel = $derived(resultRange(rangeOffset, data.notificationItems.length, data.resultCount))
	let selected = $state<string[]>([])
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

	function selectGroup(items: NotificationItem[], checked: boolean): void {
		const ids = items.map(notification => notification.id)
		const others = selected.filter(id => !ids.includes(id))
		selected = checked ? [...others, ...ids] : others
	}

	const motion = (ms: number): number => (prefersReducedMotion.current ? 0 : ms)

	afterNavigate(() => selectAll(false))
</script>

<Head name={data.siteName} title={m.nav_notifications()} />

<h1 class="ctnr">
	{m.nav_notifications()} <span class="grey-text">({formatNumber(data.unreadNotificationCount)})</span>
</h1>

<div class="ctnr flex <md:flex-col gap-8 pt-6 <md:gap-3 <md:pt-3">
	<div class="flex flex-col gap-6 md:w-56 shrink-0">
		<TabNav tabData={viewTabs} hrefForTab={viewHref} ariaLabel={m.account_filter_notifications()} labelForTab={view => viewLabels[view]()} vertical class="w-full pl-0">
			{#snippet tabSuffix(view)}
				{const count = $derived(data.counts[view as NotificationView])}
				{#if view === "unread" && count > 0}
					<!-- the same indicator as in the navbar, which is hidden from screen readers -->
					<span class="flex pr-3 <md:pr-0">
						<NotificationBadge {count} />
						<span class="sr-only">{formatNumber(count)}</span>
					</span>
				{:else}
					<span class="grey-text text-sm tabular-nums pr-3 <md:pr-0">{formatNumber(count)}</span>
				{/if}
			{/snippet}
		</TabNav>
		<div class="flex flex-col gap-2 text-sm <md:hidden">
			<span id="sort-label" class="grey-text">{m.account_sort_by()}</span>
			<SortSelect id="sort" labelledby="sort-label" oldestFirst={data.oldestFirst} view={data.view} />
		</div>
	</div>

	<div class="flex min-w-0 flex-1 flex-col gap-4">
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
						id="mark-selected-notifications"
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
						<span class="grey-text text-sm tabular-nums <sm:hidden" aria-live="polite">{rangeLabel}</span>
						<div class="md:hidden">
							<span id="sort-label-compact" class="sr-only">{m.account_sort_by()}</span>
							<SortSelect
								id="sort-compact"
								labelledby="sort-label-compact"
								class="w-auto py-1.5 pl-3 pr-9"
								oldestFirst={data.oldestFirst}
								view={data.view} />
						</div>
						<form
							method="POST"
							action={notificationUrl(data, "markAll")}
							{@attach fromAction(enhance)}>
							<button type="submit" class="btn btn-sm btn-secondary" disabled={data.unreadNotificationCount === 0}>
								{m.account_mark_all_read()}
							</button>
						</form>
					</div>
				{/if}
			</div>
		</div>

		<!-- Headings and rows share one list, so a notification can move between date groups, and those shown by both filters slide to their new positions -->
		<!-- Old and new lists share a grid cell while one replaces the other -->
		<div class="grid grid-cols-[minmax(0,1fr)]">
			{#key list.generation}
				<div
					class="relative col-start-1 row-start-1 flex min-w-0 flex-col gap-3"
					in:fade={{ duration: motion(200), delay: motion(150) }}
					out:fade={{ duration: motion(150) }}>
					{#each list.entries as entry (entry.key)}
						<div
							animate:flip={{ duration: motion(250) }}
							in:fade={{ duration: motion(200), delay: motion(150) }}
							out:fade={{ duration: motion(150) }}>
							{#if "title" in entry}
								{const chosen = $derived(entry.notifications.filter(notification => selected.includes(notification.id)).length)}
										<h2 class="grey-text flex pt-3 pb-1 pl-3 text-sm">
											<label class="flex cursor-pointer items-center gap-3">
												<input
													type="checkbox"
													checked={chosen === entry.notifications.length}
													indeterminate={chosen > 0 && chosen < entry.notifications.length}
													onchange={event => selectGroup(entry.notifications, event.currentTarget.checked)}
													class="shrink-0" />
												{entry.title}
											</label>
										</h2>
							{:else}
								{const notification = $derived(entry.notification)}
								<div class={["card notification-card min-h-14 items-stretch overflow-hidden transition-colors duration-300", { "bg-darker": notification.read }]}>
									<!-- The whole left end of the row selects the notification, not only the checkbox -->
									<label class="flex shrink-0 cursor-pointer items-start px-3 pt-7 hover:bg-white/5">
										<input
											type="checkbox"
											name="notification"
											form="mark-selected-notifications"
											value={notification.id}
											bind:group={selected}
											aria-label={m.account_select_notification({ note: notification.note })}
											class="shrink-0" />
									</label>
									<div class="flex min-w-0 flex-1 flex-col gap-2 py-4 pr-4 pl-2">
										<div class="flex items-center gap-3">
											<!-- the padding and matching negative margin enlarge what can be clicked without moving anything -->
											<User user={notification.sender} size="2.5rem" bg="background" class="shrink-0 -my-2 -ml-2 py-2 pl-2" />
											<div class="min-w-0 flex-1 break-words font-bold">
												{notificationNotes[notification.type]?.() ?? notification.type}
											</div>
											<Time date={notification.created} class="grey-text text-sm shrink-0" />
											<span class={["size-2 shrink-0 rounded-full bg-violet-500 transition-opacity duration-300", { "opacity-0": notification.read }]}></span>
										</div>
										<div class="min-w-0 break-words">
											<NotificationLink
												{notification}
												action={notificationUrl(data, "open")}
												class="light-text break-words underline" />
										</div>
									</div>
								</div>
							{/if}
						</div>
					{/each}
				</div>
			{/key}
		</div>
		{#if data.notificationItems.length === 0}
			<h2 class="pt-12 text-center" in:fade={{ duration: motion(200), delay: motion(150) }}>
				{#if data.view === "unread"}
					{m.account_no_unread_notifications()}
				{:else if data.view === "all"}
					{m.account_no_notifications()}
				{:else}
					{m.account_no_matching_notifications()}
				{/if}
			</h2>
		{/if}
		{#if data.pages > 1}
			<Pagination totalPages={data.pages} />
		{/if}
	</div>
</div>

<style>
	/* Smaller than the Site's usual checkboxes, to suit the compact rows. A size utility can't override the global style */
	input[type="checkbox"] {
		width: 1rem;
		height: 1rem;
		/* the usual rounding would make one this small look like a radio button */
		border-radius: 0.25rem;
		/* unread rows share the usual checkbox colour, so these need their own to stand out */
		background-color: var(--background);
		border-color: color-mix(in srgb, var(--grey-text) 60%, transparent);
	}

	.notification-card {
		flex-direction: row;
	}
</style>
