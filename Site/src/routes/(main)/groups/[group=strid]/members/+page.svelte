<script lang="ts">
	import Head from "#components/Head.svelte"
	import UserCard from "#components/UserCard.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.social_members_of({ name: data.name })} />

<h1 class="ctnr">
	{m.social_members_of_count({ name: data.name, count: data.memberCount })}
</h1>

<div class="ctnr users pt-12 grid">
	{#each data.members as user, num}
		<UserCard {user} {num} total={data.members.length} />
	{/each}
</div>

<style>
	.users {
		font-size: 0.9rem;

		grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
		column-gap: 1rem;
		row-gap: 1rem;
		place-items: center start;
	}
</style>
