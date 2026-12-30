<script lang="ts">
	import { onMount } from "svelte"
	import { isHttpError } from "@sveltejs/kit"
	import { invalidate } from "$app/navigation"
	import { page } from "$app/state"
	import Head from "#components/Head.svelte"
	import ModelPreview from "#components/ModelPreview.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { activeTab, linkedTabData } from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { avatarModelUrl } from "#lib/character.ts"
	import { pageNumber } from "#lib/pageNumber.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import type { PageData } from "./$types"
	import type { Asset } from "./wardrobe.ts"
	import AvatarItem from "./AvatarItem.svelte"
	import BodyPalette from "./BodyPalette.svelte"
	import Outfits from "./Outfits.svelte"
	import { changeOutfit, equip, paint, regenerate, unequip } from "./character.remote"
	import { emptyMessage } from "./emptyMessage.ts"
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

	onMount(() => {
		if (!data.avatar.version) run(() => regenerate())
	})
</script>

<Head name={data.siteName} title={m.nav_character()} />

<div class="character light-text">
	<h1>{m.nav_character()}</h1>
	<div class="workspace">
		<section aria-label={m.asset_your_character()}>
			<ModelPreview {image} {model} alt={m.asset_your_character()} {busy} initial3D />
			<button class="regenerate" disabled={busy} onclick={() => run(() => regenerate())}>
				<fa fa-rotate class={[{ "animate-spin": busy }]}></fa>{busy
					? m.asset_regenerating()
					: m.asset_regenerate()}
			</button>
			{#if message}<p class="error" role="alert">{message}</p>{/if}
			<div class="flex justify-between items-center pt-5.5 pb-3">
				<h2>{m.character_wearing()}<span>{wearing.length}</span></h2>
				{#if wearing.length}
					<button
						class="clear"
						disabled={busy}
						onclick={() => run(() => changeOutfit({ action: "clear" }))}
					>
						{m.character_clear()}
					</button>
				{/if}
			</div>
			<div class="thumbs">
				{#each wearing as asset (asset.id)}
					<AvatarItem {asset} {select} {busy} worn />
				{:else}
					<p class="empty">{m.character_no_items()}</p>
				{/each}
			</div>
		</section>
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
		max-width: 1068px;
		margin-inline: auto;
		padding-inline: 16px;
		--character-purple: #6b2cef;
		--tab-active: #c6abff;
		--muted: #bbb8c6;
		--tab-gap: 26px;
	}
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 36.87%) minmax(0, 1fr);
		gap: 28px;
		align-items: start;
	}
	section {
		min-width: 0;
	}
	h1 {
		font-size: 30px;
		font-weight: 700;
		letter-spacing: -0.9px;
		line-height: 1.4;
		padding-bottom: 20px;
	}
	.character :global(h2) {
		font-size: 21px;
		font-weight: 680;
		letter-spacing: -0.55px;
		line-height: 1.4;
	}
	h2 span {
		color: #bbb8c6;
		font-size: 15px;
		font-weight: 500;
		padding-inline-start: 6px;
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
		--pill-pad: 8px;
	}
	.regenerate,
	.clear {
		color: #c6adff;
		font-weight: 550;
		font-size: 15px;
		border: none;
		background: none;
		padding: 0;
	}
	.regenerate {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		border-radius: 8px;
		width: 100%;
		min-height: 45px;
		margin-top: 12px;
		background: #242328;
		transition: background 0.16s;
	}
	.regenerate:enabled:hover {
		background: #39373f;
	}
	.clear {
		font-size: 14px;
	}
	.clear:hover {
		text-decoration: underline;
	}
	.thumbs,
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
	.empty,
	.error {
		grid-column: 1/-1;
		text-align: center;
		color: #bbb8c6;
		padding-block: 55px;
		font-size: 14px;
	}
	.error {
		color: #ff939c;
		padding-block: 10px;
	}
	.thumbs .empty {
		padding-block: 14px;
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
			gap: 16px;
		}
		.character :global(h2) {
			font-size: 18px;
		}
		.clear {
			font-size: 13px;
			white-space: nowrap;
		}
		.thumbs {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (max-width: 767px) {
		h1 {
			font-size: 24px;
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
		.regenerate {
			margin-top: 10px;
			min-height: 44px;
			font-size: 14px;
		}
		.thumbs {
			grid-template-columns: repeat(6, minmax(0, 1fr));
			gap: 8px;
		}
		.items {
			grid-template-columns: repeat(3, minmax(0, 30%));
			padding-top: 13px;
			row-gap: 15px;
		}
	}
</style>
