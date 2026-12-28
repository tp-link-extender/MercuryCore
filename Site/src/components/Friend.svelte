<script lang="ts">
	import User from "#components/User.svelte"
	import { tooltip } from "#lib/ui/tooltip.ts"

	const { friend, profile = false }: {
		friend: UserWithModeration
		profile?: boolean
	} = $props()
</script>

<a class:profile href="/user/{friend.username}" aria-label={friend.username} {@attach tooltip}>
	<User user={friend} image size="var(--headshot)" bg="accent" />
	<span class={["truncate max-w-full", { "line-through": friend.moderated }]}>{friend.username}</span>
</a>

<style>
	a {
		width: calc(100% / 6);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding: 2px;
		color: var(--light-text);
		text-decoration: none;
		font-size: 14px;
	}
	a:hover { color: var(--link); }
	a :global(.pfp img) { clip-path: circle(50%); }
	.profile { --headshot: min(105px, 10.8cqi); width: 12.5%; padding-inline: 5px; }
	@container (max-width: 850px) {
		.profile { --headshot: 14cqi; width: calc(100% / 6); }
	}
	@container (max-width: 550px) {
		.profile { --headshot: 20cqi; width: 25%; font-size: 12px; }
	}
	@media (max-width: 1023px) {
		a:not(.profile) { width: 20%; gap: 8px; font-size: 12px; }
	}
</style>
