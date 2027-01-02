<script lang="ts">
	import type { ComponentProps, Snippet } from "svelte"
	import ItemCard from "#components/ItemCard.svelte"
	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { encode } from "#lib/urlName.ts"

	const { asset, children, creator, num, serial, total }: {
		asset: ComponentProps<typeof ItemCard>["asset"]
		children?: Snippet
		creator?: string
		num: number
		serial?: number
		total: number
	} = $props()
</script>

<a
	class="item-link"
	href="/catalog/{asset.id}/{encode(asset.name)}"
	in:fade|global={{ num: Math.min(num, 5), total }}
>
	<ItemCard --item-name-size="15px" --item-name-mobile-size="14px" {asset} {serial} />
	<span class="grey-text truncate">
		{creator ? m.games_creator({ username: creator }) : m.asset_unknown_owner()}
	</span>
	{@render children?.()}
</a>

<style>
	.item-link {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 3px;
		font-size: 15px;
		min-width: 0;
		text-decoration: none;
	}
	a.item-link,
	a.item-link:hover {
		color: var(--light-text);
	}
</style>
