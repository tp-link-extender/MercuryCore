<script lang="ts">
	import { onMount } from "svelte"
	import { flip } from "svelte/animate"
	import { fade } from "svelte/transition"
	import Head from "#components/Head.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import {
		type NotificationView,
		notificationUrl,
		notificationViews,
	} from "#lib/notifications.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { afterNavigate } from "$app/navigation"
	import { groupByDate } from "./dateGroups.ts"
	import { motion } from "./motion.ts"
	import NotificationRow from "./NotificationRow.svelte"
	import SortSelect from "./SortSelect.svelte"
	import Toolbar from "./Toolbar.svelte"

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

	// Use UTC until hydration so the server and browser agree on the initial groups.
	let localTime = $state(false)
	const dateGroups = $derived.by(() => {
		const groups = groupByDate(data.notificationItems, data.now, localTime)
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

	const selectionForm = "mark-selected-notifications"
	let selected = $state<string[]>([])

	function selectGroup(items: NotificationItem[], checked: boolean): void {
		const ids = items.map(notification => notification.id)
		const others = selected.filter(id => !ids.includes(id))
		selected = checked ? [...others, ...ids] : others
	}

	afterNavigate(() => {
		selected = []
	})
</script>

<Head name={data.siteName} title={m.nav_notifications()} />

<h1 class="ctnr">
	{m.nav_notifications()} <span class="grey-text">({formatNumber(data.unreadNotificationCount)})</span>
</h1>

<div class="notifications ctnr flex <md:flex-col gap-8 pt-6 <md:gap-3 <md:pt-3">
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
		<Toolbar {data} form={selectionForm} bind:selected />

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
								<NotificationRow notification={entry.notification} action={notificationUrl(data, "open")}
									form={selectionForm} bind:selected />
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
	.notifications :global(input[type="checkbox"]) {
		width: 1rem;
		height: 1rem;
		/* the usual rounding would make one this small look like a radio button */
		border-radius: 0.25rem;
		/* unread rows share the usual checkbox colour, so these need their own to stand out */
		background-color: var(--background);
		border-color: color-mix(in srgb, var(--grey-text) 60%, transparent);
	}
</style>
