<script lang="ts">
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import Pagination from "#components/Pagination.svelte"
	import SearchInput from "#components/SearchInput.svelte"
	import Tab from "#components/Tab.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import UserCard from "#components/UserCard.svelte"
	import { acceptForm, declineForm } from "#lib/interactions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { resultRange } from "#lib/resultRange.ts"
	import { useSearchNavigation } from "#lib/ui/useSearchNavigation.ts"
	import type { PageProps } from "./$types"

	const { data }: PageProps = $props()
	const tabs = ["Friends", "Following", "Followers", "Requests"]
	let tabData = $derived(
		linkedTabData(data.url, tabs, tabs.find(tab => tab.toLowerCase() === data.tab) ?? "Friends")
	)
	const tabLabels: { [_: string]: () => string } = Object.freeze({
		Followers: m.account_followers,
		Following: m.account_following,
		Friends: m.nav_friends,
		Requests: m.account_requests
	})
	const tabHref = (tab: string): string =>
		tab === "Friends" ? "/friends" : `/friends?tab=${tab.toLowerCase()}`

	let searchValue = $state(untrack(() => data.search))
	const search = useSearchNavigation(() => {
		searchValue = data.search
	})

	function submitSearch(event?: SubmitEvent): void {
		event?.preventDefault()
		search.submit(searchValue)
	}

	const rangeLabel = $derived(resultRange(data.offset, data.users.length, data.resultCount))
	const emptyMessages = Object.freeze({
		followers: m.account_no_followers,
		following: m.account_not_following,
		friends: m.account_no_friends,
		requests: m.account_no_friend_requests
	})
</script>

<Head name={data.siteName} title={m.nav_friends()} />

<h1 class="ctnr">{m.nav_friends()}</h1>

<nav aria-label={m.nav_friends()} class="ctnr pt-4" data-sveltekit-reset="false">
	<TabNav bind:tabData hrefForTab={tabHref} labelForTab={tab => tabLabels[tab]()} compact justify>
		{#snippet tabSuffix(tab)}
			{#if tab === "Requests" && data.requestCount > 0}
				<NotificationBadge count={data.requestCount} />
				<span class="sr-only">{m.account_pending_count({ count: data.requestCount })}</span>
			{/if}
		{/snippet}
	</TabNav>
</nav>

{#each tabs as tab (tab)}
	<Tab bind:tabData linked>
		{@render userList()}
	</Tab>
{/each}

{#snippet userList()}
	<div class="ctnr request-list pt-8">
		<div class="flex flex-wrap items-center justify-end gap-3 pb-2">
			{#if data.tab === "friends"}
				<form action="/friends" onsubmit={submitSearch} role="search" aria-label={m.nav_friends()} class="flex-1 <sm:basis-full">
					<div class="w-full max-w-96">
						<SearchInput name="q" bind:value={searchValue} oninput={() => search.schedule(submitSearch)} label={m.account_search_friends()} />
					</div>
				</form>
			{/if}
			<div class="grey-text text-right text-sm tabular-nums" aria-live="polite">
				{rangeLabel}
			</div>
		</div>
		{#if data.users.length > 0}
			<div class="pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 md:gap-4 justify-items-start">
				{#each data.users as user, num (user.username)}
					{#snippet requestActions()}
						<form {...acceptForm.for(user.username)} class="flex flex-1">
							<button class="btn btn-secondary w-full request-accept" aria-label={m.account_accept_request_from({ username: user.username })}>
								{m.account_accept()}
							</button>
						</form>
						<form {...declineForm.for(user.username)} class="flex flex-1">
							<button class="btn btn-red-secondary w-full request-decline" aria-label={m.account_decline_request_from({ username: user.username })}>
								{m.account_decline()}
							</button>
						</form>
					{/snippet}
					<UserCard
						compactMobile
						{user}
						{num}
						total={data.users.length}
						actions={data.tab === "requests" ? requestActions : undefined} />
				{/each}
			</div>
			{#if data.pages > 1}
				<Pagination totalPages={data.pages} />
			{/if}
		{:else}
			<h2 class="pt-12 text-center">
				{data.search ? m.account_no_friends_match() : emptyMessages[data.tab]()}
			</h2>
		{/if}
	</div>
{/snippet}

<style>
	@media (max-width: 767px) {
		nav :global(ul.horizontal.justified) {
			column-gap: 5px;
		}

		.request-accept, .request-decline {
			min-height: 44px;
		}
	}

	.request-list {
		font-size: 0.9rem;
	}

	.request-accept {
		border-radius: 0 0 0 var(--rounding);
	}

	.request-decline {
		border-radius: 0 0 var(--rounding) 0;
		border-left-width: 0;
	}
</style>
