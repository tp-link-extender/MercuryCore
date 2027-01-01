<script lang="ts" module>
	export const friendsUrl = (username: string, owner: boolean): string =>
		owner ? "/friends" : `/user/${username}/friends`
</script>

<script lang="ts">
	import RTV from "#components/RTV.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	const { data, owner }: { data: PageData; owner: boolean } = $props()
	const stats = $derived([
		{ count: data.friendCount, href: friendsUrl(data.username, owner), label: m.nav_friends() },
		{ count: data.followerCount, href: owner ? "/friends?tab=followers" : `/user/${data.username}/followers`, label: m.account_followers() },
		{ count: data.followingCount, href: owner ? "/friends?tab=following" : `/user/${data.username}/following`, label: m.account_following() },
	])
</script>

<div class="stats">
	{#each stats as stat}
		<a href={data.restricted ? undefined : stat.href}>{stat.label}<strong>{formatNumber(stat.count)}</strong></a>
	{/each}
	<RTV amount={data.rtv} symbol={data.currencySymbol} profile />
</div>

<style>
	.stats { display: flex; align-items: center; gap: 22px; font-size: 13px; text-align: center; }
	.stats a, .stats :global(.tooltip) { color: var(--muted); text-decoration: none; }
	.stats strong, .stats :global(h2) { display: block; padding-top: 3px; color: var(--light-text); font-size: 21px; line-height: 1.2; font-weight: 650; }
	.stats a[href]:hover strong { color: var(--link); }
	@media (max-width: 1023px) {
		.stats { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
	}
	@media (max-width: 767px) {
		.stats { font-size: 12px; }
		.stats strong, .stats :global(h2) { font-size: 19px; }
	}
</style>
