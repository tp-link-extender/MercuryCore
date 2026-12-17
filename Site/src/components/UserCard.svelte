<script lang="ts">
	import type { Snippet } from "svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"

	const {
		user,
		num,
		total,
		actions
	}: {
		actions?: Snippet
		user: BasicUser
		num: number
		total: number
	} = $props()
</script>

{#snippet avatar()}
	<User {user} image size="6rem" bg="accent" />
{/snippet}

{#if actions}
	<div
		in:fade|global={{ num, total, max: 12 }}
		class="card bg-darker w-full max-w-100">
		<a
			class="flex p-6 text-white no-underline break-all"
			href="/user/{user.username}"
			aria-label={user.username}>
			{@render avatar()}
			<span class="pl-12 text-xl">{user.username}</span>
		</a>
		<div class="flex gap-2 px-2 break-all">
			{@render actions()}
		</div>
	</div>
{:else}
	<a
		in:fade|global={{ num, total, max: 12 }}
		class="card bg-darker light-text h-full w-full max-w-100 flex flex-row no-underline"
		href="/user/{user.username}">
		<div class="p-6 flex">
			{@render avatar()}
		</div>
		<p class="w-fit break-all text-base p-6">
			{user.username}
		</p>
	</a>
{/if}
