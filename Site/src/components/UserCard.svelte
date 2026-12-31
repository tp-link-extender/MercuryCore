<script lang="ts">
	import type { Snippet } from "svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"

	const {
		user,
		num,
		total,
		compactMobile = false,
		actions
	}: {
		actions?: Snippet
		compactMobile?: boolean
		user: UserWithModeration
		num: number
		total: number
	} = $props()
</script>

{#snippet identity()}
	<div class={["flex", !actions && "p-6"]}>
		<User {user} image size="var(--card-avatar-size, 6rem)" bg="accent" />
	</div>
	<span class={["break-all", actions ? "pl-12 text-xl" : "w-fit text-base p-6", { "line-through": user.moderated }]}>
		{user.username}
	</span>
	{#if compactMobile}
		<fa fa-chevron-right aria-hidden="true" class="grey-text text-xs md:hidden"></fa>
	{/if}
{/snippet}

{#if actions}
	<div
		in:fade|global={{ num, total, max: 12 }}
		class={["card bg-darker w-full max-w-100", { compact: compactMobile }]}>
		<a
			class="flex flex-1 p-6 text-white no-underline break-all"
			href="/user/{user.username}"
			aria-label={user.username}>
			{@render identity()}
		</a>
		<div class="flex">
			{@render actions()}
		</div>
	</div>
{:else}
	<a
		in:fade|global={{ num, total, max: 12 }}
		class={["card bg-darker light-text h-full w-full max-w-100 flex flex-row no-underline", { compact: compactMobile }]}
		aria-label={user.username}
		href="/user/{user.username}">
		{@render identity()}
	</a>
{/if}

<style>
	@media (max-width: 767px) {
		.card.compact {
			--card-avatar-size: 3.5rem;
			max-width: none;
			background: var(--accent);
		}
		a.compact, .compact > a {
			align-items: center;
			gap: 14px;
			padding: 12px 16px;
		}
		a.compact > div {
			padding: 0;
		}
		a.compact > span, .compact > a > span {
			flex: 1;
			min-width: 0;
			padding: 0;
			font-size: 1rem;
			font-weight: 600;
		}
	}
</style>
