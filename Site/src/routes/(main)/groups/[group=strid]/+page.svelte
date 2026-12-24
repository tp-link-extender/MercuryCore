<script lang="ts">
	import Head from "#components/Head.svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { joinForm, leaveForm } from "./membership.remote"

	const { data } = $props()

	const membershipForm = $derived(
		(data.in ? leaveForm : joinForm).for(data.id)
	)
</script>

<Head name={data.siteName} title={data.name} />

<div class="ctnr">
	<div>
		<h1>{data.name}</h1>
		<div class="flex">
			<b class="pr-2">{m.social_by()}</b>
			{#if data.owner}
				<User user={data.owner} full thin bg="accent" size="1.5rem" />
			{:else}
				<i>{m.social_unknown_owner()}</i>
			{/if}
		</div>
		<div class="flex pt-6 justify-between">
			<a
				href="/groups/{data.id}/members"
				class="light-text text-center no-underline">
				{m.social_members()}
				<h3 class="light-text">
					{data.memberCount}
				</h3>
			</a>
			<form {...membershipForm} class="self-center">
				<button
					class={[
						"btn",
						data.in ? "btn-red-secondary" : "btn-primary"
					]}>
					{#if data.in}
						{m.social_leave()}
					{:else}
						{m.social_join()}
					{/if}
				</button>
			</form>
		</div>
	</div>
</div>
