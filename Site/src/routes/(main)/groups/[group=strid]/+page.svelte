<script lang="ts">
	import Head from "#components/Head.svelte"
	import User from "#components/User.svelte"
	import { joinForm, leaveForm } from "./membership.remote"

	const { data } = $props()

	const membershipForm = $derived(
		(data.in ? leaveForm : joinForm).for(data.id)
	)
</script>

<Head name={data.siteName} title={data.name} />

<div class="ctnr max-w-240">
	<div class="px-6">
		<h1>{data.name}</h1>
		<div class="flex">
			<b class="pr-2">by</b>
			{#if data.owner}
				<User user={data.owner} full thin bg="accent" size="1.5rem" />
			{:else}
				<i>Unknown owner</i>
			{/if}
		</div>
		<div class="flex pt-6 justify-between">
			<a
				href="/groups/{data.id}/members"
				class="light-text text-center no-underline pl-6">
				Members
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
						Leave
					{:else}
						Join
					{/if}
				</button>
			</form>
		</div>
	</div>
</div>
