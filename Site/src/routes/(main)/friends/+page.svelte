<script lang="ts">
	import { onDestroy, untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import Pagination from "#components/Pagination.svelte"
	import SearchInput from "#components/SearchInput.svelte"
	import Tab from "#components/Tab.svelte"
	import { linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import UserCard from "#components/UserCard.svelte"
	import { acceptForm, declineForm } from "#lib/interactions.remote.ts"
	import { resultRange } from "#lib/resultRange.ts"
	import { FriendSearch } from "#lib/ui/friendSearch.ts"
	import { afterNavigate, beforeNavigate, goto } from "$app/navigation"
	import { page } from "$app/state"
	import type { PageProps } from "./$types"

	const { data }: PageProps = $props()
	const tabs = ["Friends", "Following", "Followers", "Requests"]
	let tabData = $derived(
		linkedTabData(data.url, tabs, tabs.find(tab => tab.toLowerCase() === data.tab) ?? "Friends")
	)
	const tabHref = (tab: string): string =>
		tab === "Friends" ? "/friends" : `/friends?tab=${tab.toLowerCase()}`

	let searchValue = $state(untrack(() => data.search))
	const search = new FriendSearch()

	beforeNavigate(({ type, to }) => {
		if (!search.isSearch(type, to?.url)) search.cancel()
	})

	afterNavigate(({ type, to }) => {
		if (search.isSearch(type, to?.url)) return
		search.cancel()
		searchValue = data.search
	})

	onDestroy(() => search.cancel())

	function submitSearch(event?: SubmitEvent): void {
		event?.preventDefault()
		search.submit(page.url.href, searchValue, url => goto(url, { replace: true, reset: false }))
			.catch(error => console.error("Could not update friend search", error))
	}

	const rangeLabel = $derived(resultRange(data.offset, data.users.length, data.resultCount))
	const emptyMessages = Object.freeze({
		followers: "You have no followers yet.",
		following: "You are not following anyone yet.",
		friends: "You have no friends yet.",
		requests: "No friend requests."
	})
</script>

<Head name={data.siteName} title="Friends" />

<h1 class="text-center">Friends</h1>

<nav aria-label="Friends" class="ctnr pt-4" data-sveltekit-reset="false">
	<TabNav bind:tabData hrefForTab={tabHref} compact justify class="<sm:[&>li]:min-w-1/2">
		{#snippet tabSuffix(tab)}
			{#if tab === "Requests" && data.requestCount > 0}
				<NotificationBadge count={data.requestCount} />
				<span class="sr-only">({data.requestCount} pending)</span>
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
				<form action="/friends" onsubmit={submitSearch} role="search" aria-label="Friends" class="flex-1 <sm:basis-full">
					<div class="w-full max-w-96">
						<SearchInput name="q" bind:value={searchValue} oninput={() => search.schedule(submitSearch)} label="Search friends" />
					</div>
				</form>
			{/if}
			<div class="grey-text text-right text-sm tabular-nums" aria-live="polite">
				{rangeLabel}
			</div>
		</div>
		{#if data.users.length > 0}
			<div class="pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 justify-items-center">
				{#each data.users as user, num (user.username)}
					{#snippet requestActions()}
						<form {...acceptForm.for(user.username)} class="flex flex-1">
							<button class="btn btn-secondary w-full request-accept" aria-label="Accept request from {user.username}">
								Accept
							</button>
						</form>
						<form {...declineForm.for(user.username)} class="flex flex-1">
							<button class="btn btn-red-secondary w-full request-decline" aria-label="Decline request from {user.username}">
								Decline
							</button>
						</form>
					{/snippet}
					<UserCard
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
				{data.search ? "No friends match your search." : emptyMessages[data.tab]}
			</h2>
		{/if}
	</div>
{/snippet}

<style>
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
