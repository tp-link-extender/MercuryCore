<script lang="ts">
	import { refreshHeadshots } from "#lib/headshots.ts"
	import { isHttpError } from "@sveltejs/kit"
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { activeTab, linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { avatarModelUrl } from "#lib/character.ts"
	import { pageNumber } from "#lib/pageNumber.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { invalidate } from "$app/navigation"
	import { page } from "$app/state"
	import type { PageData } from "./$types"
	import AvatarItem from "./AvatarItem.svelte"
	import BodyPalette from "./BodyPalette.svelte"
	import { changeOutfit, equip, paint, regenerate, unequip } from "./character.remote"
	import { emptyMessage } from "./emptyMessage.ts"
	import Outfits from "./Outfits.svelte"
	import Preview from "./Preview.svelte"
	import type { Asset } from "./wardrobe.ts"
	import { equippedItems, groups, itemsIn, wornItems } from "./wardrobe.ts"

	const { data }: { data: PageData } = $props()
	const url = $derived(page.url)
	const tabs = ["Recent", "Accessories", "Clothing", "Body", "Outfits"]
	const requested = $derived(url.searchParams.get("tab"))
	const legacyGroup = $derived(tabs.find(group => groups[group].includes(requested ?? "")))
	const group = $derived(legacyGroup ?? activeTab(tabs, requested))
	const category = $derived(
		activeTab(groups[group], legacyGroup ? requested : url.searchParams.get("category"))
	)
	const main = $derived(linkedTabData(url.href, tabs, group))
	const sub = $derived(linkedTabData(url.href, groups[group], category, "category"))
	const assets = $derived(equippedItems(data.inventory, data.packages, data.equipment))
	const wearing = $derived(wornItems(assets, data.packages))
	const items = $derived(itemsIn(assets, category))
	const saved = $derived(category === "Saved outfits")
	const palette = $derived(category === "Body colours")
	const pageSize = 20
	const pages = $derived(Math.ceil((saved ? data.outfits.length : items.length) / pageSize))
	const current = $derived(Math.max(1, Math.min(pages, pageNumber(url.searchParams.get("p")))))
	const start = $derived((current - 1) * pageSize)
	const base = $derived.by(() => {
		const link = new URL(url.href)
		link.searchParams.set("p", String(current))
		return link.href
	})
	const image = $derived(`/api/avatar/${data.user.username}-body?r=${data.avatar.version ?? 0}`)
	const model = $derived(
		data.avatar.model && data.avatar.version
			? avatarModelUrl(data.user.username, data.avatar.version)
			: undefined
	)
	let busy = $state(false)
	let message = $state("")

	function href(tab: string, child?: string): string {
		const search = new URLSearchParams({ tab })
		if (child) search.set("category", child)
		return `?${search}`
	}

	async function run(operation: () => Promise<boolean>): Promise<boolean> {
		if (busy) return false
		busy = true
		message = ""
		try {
			const rendered = await operation()
			await invalidate("app:character")
			if (rendered && data.avatar.version)
				refreshHeadshots(data.user.username, data.avatar.version)
			if (!rendered) message = m.asset_avatar_render_failed()
			return rendered
		} catch (err) {
			message = isHttpError(err) ? err.body.message : m.character_error()
			return false
		} finally {
			busy = false
		}
	}

	function select(asset: Asset): void {
		const change = asset.wearing ? unequip : equip
		run(() => change({ id: asset.id.toString() }))
	}
</script>

<Head name={data.siteName} title={m.nav_character()} />

<div class="ctnr character light-text">
	<h1>{m.nav_character()}</h1>
	<div class="workspace">
		<Preview {image} {model} {wearing} {busy} {message} {select}
			onregenerate={() => run(() => regenerate())}
			onclear={() => run(() => changeOutfit({ action: "clear" }))} />
		<section class="wardrobe" data-sveltekit-reset="false" aria-label={m.character_wardrobe()}>
			<h2>{m.character_wardrobe()}</h2>
			<TabNav
				tabData={main}
				compact
				labelForTab={tabLabel}
				hrefForTab={tab => href(tab)}
				ariaLabel={m.character_wardrobe()}
			/>
			<div class={["categories", { body: group === "Body" }]}>
				<TabNav
					tabData={sub}
					compact
					pills
					labelForTab={tabLabel}
					hrefForTab={tab => href(group, tab)}
					ariaLabel={tabLabel(group)}
				/>
			</div>
			{#key [group, category, current].join("/")}
				<div class="panel">
					{#if palette}
						<BodyPalette
							colours={data.bodyColours}
							{busy}
							save={colours => run(() => paint(colours))}
						/>
					{:else}
						{#if saved}
							<Outfits
								outfits={data.outfits.slice(start, start + pageSize)}
								items={data.equipment.worn}
								colours={data.bodyColours}
								{image}
								{busy}
								{run}
								{message}
							/>
						{:else}
							<div class="items">
								{#each items.slice(start, start + pageSize) as asset (asset.id)}
									<AvatarItem {asset} {select} {busy} />
								{:else}
									<p class="empty">
										{emptyMessage(category) ?? m.asset_none_recent()}
									</p>
								{/each}
							</div>
						{/if}
						<Pagination totalPages={pages} baseUrl={base} />
					{/if}
				</div>
			{/key}
		</section>
	</div>
</div>

<style>
	.character {
		width: 100%;
		--character-purple: #6b2cef;
		--tab-active: #c6abff;
		--muted: #bbb8c6;
		--tab-gap: 26px;
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 36.87%) minmax(0, 1fr);
		gap: 40px;
		align-items: start;
	}
	section {
		min-width: 0;
	}
	h1 {
		line-height: 1.4;
		padding-bottom: 24px;
	}
	.character :global(h2) {
		font-size: 21px;
		font-weight: 680;
		letter-spacing: -0.55px;
		line-height: 1.4;
	}
	.wardrobe h2 {
		padding-bottom: 4px;
	}
	.wardrobe :global(.horizontal:not(.pills) .horizontal-link) {
		font-size: 15px;
		display: grid;
		place-items: center;
		min-height: 51px;
	}
	.categories {
		padding-top: 16px;
		min-width: 0;
	}
	.categories.body {
		--pill-gap: 5px;
		--pill-pad: 6px;
	}
	.items {
		display: grid;
		align-items: start;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 10px;
	}
	.items {
		grid-template-columns: repeat(4, minmax(0, 21.75%));
		justify-content: space-between;
		gap: 17px 0;
		padding-top: 16px;
	}
	.empty {
		grid-column: 1/-1;
		text-align: center;
		color: #bbb8c6;
		padding-block: 55px;
		font-size: 14px;
	}
	@media (prefers-reduced-motion: no-preference) {
		.panel {
			animation: appear 200ms linear;
		}
	}
	@keyframes appear {
		from {
			opacity: 0;
		}
	}
	@media (min-width: 768px) and (max-width: 900px) {
		.workspace {
			--tab-gap: 16px;
			gap: 24px;
		}
		.character :global(h2) {
			font-size: 18px;
		}
	}
	@media (max-width: 767px) {
		h1 {
			padding-bottom: 14px;
		}
		.workspace {
			grid-template-columns: minmax(0, 1fr);
			gap: 21px;
		}
		.wardrobe h2 {
			display: none;
		}
		.wardrobe :global(.horizontal:not(.pills) .horizontal-link) {
			font-size: 13px;
			min-height: 42px;
		}
		.categories {
			padding-top: 9px;
		}
		.items {
			grid-template-columns: repeat(3, minmax(0, 30%));
			padding-top: 13px;
			row-gap: 15px;
		}
	}
</style>
