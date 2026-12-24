<script lang="ts">
	// The friends, followers, and following pages for a user.

	import Head from "#components/Head.svelte"
	import UserCard from "#components/UserCard.svelte"

	const { data } = $props()

	const titles = Object.freeze({
		followers: () => `${data.username}'s followers`,
		following: () => `${data.username}'s following`,
		friends: () => `${data.username}'s friends`
	})
	let title = $derived(titles[data.f]())

	// Shown in place of the list when it is empty
	const emptyMessages = Object.freeze({
		followers: () => `${data.username} has no followers yet.`,
		following: () => `${data.username} is not following anyone yet.`,
		friends: () => `${data.username} has no friends yet.`
	})
</script>

<Head name={data.siteName} {title} />

<div class="ctnr max-w-full">
	<h1>{title} ({data.count})</h1>
	<a href="/user/{data.username}" class="no-underline accent-text">
		<fa fa-caret-left></fa>
		Back to {data.username}'s profile
	</a>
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
		max-width: 100%;
		font-size: 0.9rem;

		grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr));
		column-gap: 1rem;
		row-gap: 1rem;
		place-items: center start;
	}
</style>
