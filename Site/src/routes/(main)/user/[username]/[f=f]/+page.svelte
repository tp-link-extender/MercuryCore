<script lang="ts">
	import BackLink from "#components/BackLink.svelte"
	// The friends, followers, and following pages for a user.

	import Head from "#components/Head.svelte"
	import UserCard from "#components/UserCard.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()

	const titles = Object.freeze({
		followers: () => m.account_user_followers({ username: data.username }),
		following: () => m.account_user_following({ username: data.username }),
		friends: () => m.account_user_friends({ username: data.username })
	})
	let title = $derived(titles[data.f]())

	// Shown in place of the list when it is empty
	const emptyMessages = Object.freeze({
		followers: () => m.account_user_no_followers({ username: data.username }),
		following: () => m.account_user_not_following({ username: data.username }),
		friends: () => m.account_user_no_friends({ username: data.username })
	})
</script>

<Head name={data.siteName} {title} />

<div class="ctnr flex flex-col gap-2">
	<BackLink href="/user/{data.username}" label={m.account_back_to_profile({ username: data.username })} />
	<h1>{title} <span class="grey-text">({formatNumber(data.count)})</span></h1>
</div>

<div class="ctnr users pt-12 grid">
	{#each data.users as user, num}
		<UserCard {user} {num} total={data.users.length} />
	{/each}
</div>

{#if data.users.length === 0}
	<h2 class="pt-12 text-center">{emptyMessages[data.f]()}</h2>
{/if}

<style>
	.users {
		font-size: 0.9rem;

		grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr));
		column-gap: 1rem;
		row-gap: 1rem;
		place-items: center start;
	}
</style>
