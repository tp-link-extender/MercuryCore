<script lang="ts">
	import Head from "#components/Head.svelte"
	import UserCard from "#components/UserCard.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.social_members_of({ name: data.name })} />

<h1 class="ctnr">
	{m.social_members_of({ name: data.name })} <span class="grey-text">({formatNumber(data.memberCount)})</span>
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
