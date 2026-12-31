<script lang="ts">
	import type { ResaleAction } from "economy/api"
	import { tick, untrack } from "svelte"
	import AudioPlayer from "#components/AudioPlayer.svelte"
	import Comment from "#components/Comment.svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import Head from "#components/Head.svelte"
	import PostComposer from "#components/PostComposer.svelte"
	import RTV from "#components/RTV.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import User from "#components/User.svelte"
	import { catalogTabTypes, libraryTabTypes } from "#lib/assetTypes.ts"
	import { visibleCommentCount } from "#lib/comment.ts"
	import { formatDateTime, formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { canManageLimiteds } from "#lib/permissionLevels.ts"
	import { renderTypeOf } from "#lib/renderTypes.ts"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { typeLabel } from "#lib/typeLabel.ts"
	import { invalidateAll } from "$app/navigation"
	import { likeForm } from "../../../like.remote"
	import type { PageData } from "./$types"
	import AssetPreview from "./AssetPreview.svelte"
	import BuyAsset from "./BuyAsset.svelte"
	import { commentForm, rerenderForm } from "./comments.remote"
	import PackageContents from "./PackageContents.svelte"
	import PriceCard from "./PriceCard.svelte"
	import Resellers from "./Resellers.svelte"
	import { resaleAction } from "./resale.remote"

	const { data }: { data: PageData } = $props()
	const asset = $derived(data.asset)
	const assetId = $derived(asset.id)
	const library = $derived(Object.values(libraryTabTypes).includes(asset.type))
	const section = $derived(library ? "/library" : "/catalog")
	const category = $derived(Object.entries(library ? libraryTabTypes : catalogTabTypes)
		.find(([, type]) => type === asset.type)?.[0])

	const sale = $derived(asset.limited)
	const market = $derived(asset.resale)
	const best = $derived(market?.offers.find(offer => !offer.mine))
	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	let confirmation = $state<BuyAsset>()
	// Navigation can reuse this page while a previous item's request is still in flight.
	let feedback = $derived({ id: assetId, pending: false, message: "", failed: false })
	let replyingTo = $state("")
	let commentsCollapsed = $state({})

	const buy = (offer?: Offer): void => confirmation?.open(offer)

	async function submit(serial: number, change: ResaleAction): Promise<void> {
		if (feedback.pending) return
		const id = feedback.id
		feedback = { id, pending: true, message: "", failed: false }
		let message: string
		let failed: boolean
		try {
			const result = await resaleAction({ change, id, serial })
			failed = result !== "done"
			if (result === "unknown") message = m.limited_resale_uncertain()
			else if (result === "rejected") message = m.limited_changed()
			else if (change.action === "cancelResale") message = m.limited_cancel_success()
			else if (change.action === "listCopy") message = m.limited_list_success({ serial: formatNumber(serial) })
			else if (change.price === 0) message = m.limited_get_success({ serial: formatNumber(serial) })
			else message = m.limited_resale_success({ serial: formatNumber(serial) })
		} catch {
			failed = true
			message = m.limited_resale_uncertain()
		}
		if (id !== asset.id) return
		feedback = { id, pending: false, message, failed }
		await invalidateAll()
	}

	$effect(() => {
		const deadline = data.asset.forSale ? sale?.Deadline ?? 0 : market?.canSell ? 0 : market?.opensAt ?? 0
		if (!deadline || data.asset.visibility !== "Visible") return
		const delay = deadline - data.asset.checkedAt
		const timer = setTimeout(() => invalidateAll(), Math.min(Math.max(delay, 100), 2_147_483_647))
		return () => clearTimeout(timer)
	})

	let { user } = $derived(data)

	const comments = $derived(data.asset.comments)
	const commentCount = $derived(visibleCommentCount(comments))

	// SvelteKit submits the form key as the id field. All 3 schemas expect a string.
	const formId = $derived(String(data.asset.id))
	const commentFormFor = $derived(commentForm.for(formId))
	const rerenderFormFor = $derived(rerenderForm.for(formId))
	// Kept while the page shows the same asset, even if its data is reloaded, so trying again after an unconfirmed purchase can't charge twice
	const purchaseId = $derived(formId && untrack(() => data.purchaseId))
</script>

<Head name={data.siteName} title={data.asset.name} />

{#snippet commentList()}
	{#if data.asset.visibility === "Visible"}
		<PostComposer formData={commentFormFor} {user} name="content" comment
			label={m.comment_post_comment()} placeholder={m.comment_post_comment()} />
	{/if}
	{#if comments.length > 0}
		{#each comments as comment, num (comment.id)}
			<Comment
				{likeForm}
				comment={comment}
				{num}
				bind:commentsCollapsed
				bind:replyingTo
				{user} />
		{/each}
	{:else}
		<h3 class="text-center pt-6 text-base font-normal grey-text">
			{m.asset_no_comments()}
		</h3>
	{/if}
{/snippet}

{#key asset.id}
	{let tabData = $state(untrack(() => TabData(data.url, [
		"Comments",
		...(market ? ["Resellers"] : []),
		...(asset.items.length ? ["Package contents"] : []),
	])))}
	<div class="ctnr item">
		<div class="path flex items-center gap-2">
			<a href={section}>{library ? m.nav_library() : m.nav_catalog()}</a>
			<fa fa-chevron-right aria-hidden="true" class="text-xs"></fa>
			{#if category}
				<a class="category" href="{section}?tab={encodeURIComponent(category)}">{tabLabel(category)}</a>
			{:else}
				{typeLabel(asset.type)}
			{/if}
			<div class="flex items-center ml-auto gap-1">
				{#if asset.isOwner || user.permissionLevel >= 4 || (sale && canManageLimiteds(user.permissionLevel))}
					<a aria-label={m.asset_settings_label()} href="/catalog/{asset.id}/{data.slug}/settings"
						class="settings grid place-items-center size-9 text-base">
						<fa fa-sliders></fa>
					</a>
				{/if}
				{#if user.permissionLevel >= 5 && renderTypeOf(asset.type) && asset.visibility !== "Moderated" && (asset.type !== 10 || asset.visibility === "Visible")}
					<EllipsisMenu pad={false}>
						<form {...rerenderFormFor}>
							<button class="btn accent-text text-start" disabled={!!rerenderFormFor.pending}>
								<fa fa-arrows-rotate class="pr-2"></fa>
								{m.place_thumbnail_rerender_button()}
							</button>
						</form>
					</EllipsisMenu>
				{/if}
			</div>
		</div>

		<div class="hero">
			{#key `${user.id}-${asset.visibility}-${asset.fileVersion}-${asset.iconVersion}`}
				<AssetPreview {asset} busy={!!rerenderFormFor.pending}
					image={rerenderFormFor.result?.icon || `/catalog/${asset.id}/${data.slug}/icon?v=${asset.iconVersion}`} />
			{/key}
			<div class={["details", { limited: !!sale }]}>
				<div>
					<h1>{asset.name}</h1>
					<div class="creator flex items-center gap-2">
						{m.asset_by()}
						{#if data.owner}
							<User user={data.owner} size="1.6rem" full thin bg="accent" class="min-w-0 light-text font-semibold" />
						{:else}
							<i>{m.asset_unknown_owner()}</i>
						{/if}
					</div>
				</div>
				<PriceCard {data} {best} pending={feedback.pending} {buy}
					onresell={async () => {
						tabData.currentTab = "Resellers"
						await tick()
						document.getElementById("your-copies")?.focus()
					}} />
				<div class="description">
					{#if asset.description}
						<p class="whitespace-pre-wrap">{asset.description}</p>
					{:else}
						<em>{m.asset_no_description()}</em>
					{/if}
					{#if asset.type === 3 && asset.visibility !== "Moderated"}
						<AudioPlayer id={asset.id} name={asset.name} version={asset.fileVersion} />
					{/if}
				</div>
				<div class="stats">
					<div>{m.asset_type_heading()}<strong>{typeLabel(asset.type)}</strong></div>
					<div>{m.asset_sold()}<strong>{formatNumber(data.sold)}</strong></div>
					{#if sale && asset.rtv != null}
						<RTV amount={asset.rtv} symbol={data.currencySymbol} profile />
					{/if}
				</div>
				{#if sale && asset.forSale}
					<div class="col-span-full">
						<p>{m.limited_remaining({
							remaining: formatNumber(sale.Remaining),
							total: formatNumber(data.sold + BigInt(sale.Remaining))
						})}</p>
						{#if sale.Deadline}
							<p>{m.limited_until({ time: formatDateTime(sale.Deadline, undefined, "UTC") })}</p>
						{/if}
					</div>
				{:else if sale && !sale.Remaining && !market?.offers.length}
					<strong class="col-span-full">{m.limited_sold_out()}</strong>
				{/if}
			</div>
		</div>

		{#if feedback.message}
			<p role="status" class={["pb-4", feedback.failed ? "text-red-400" : "text-emerald-500"]}>{feedback.message}</p>
		{/if}
		<section class="pb-16">
			{#if market || asset.items.length}
				<TabNav bind:tabData labelForTab={tabLabel}>
					{#snippet tabSuffix(tab: string)}
						{#if tab === "Comments" || tab === "Resellers"}
							<small>{formatNumber(tab === "Comments" ? commentCount : market?.offers.length ?? 0)}</small>
						{/if}
					{/snippet}
				</TabNav>
				<Tab bind:tabData>
					{@render commentList()}
				</Tab>
				{#if market}
					<Tab bind:tabData>
						<Resellers {market} pending={feedback.pending} {buy} {submit} assetName={asset.name} symbol={data.currencySymbol} />
					</Tab>
				{/if}
				{#if asset.items.length}
					<Tab bind:tabData>
						<PackageContents items={asset.items} />
					</Tab>
				{/if}
			{:else}
				<h2 class="text-xl font-semibold pb-4">{m.asset_comments()} <small>{formatNumber(commentCount)}</small></h2>
				{@render commentList()}
			{/if}
		</section>
	</div>
	{#if best || (asset.forSale && !data.owned)}
		{#key `${asset.price}-${best?.id ?? ""}`}
			<BuyAsset bind:this={confirmation} {data} {purchaseId}
				onresale={offer => submit(offer.serial, { action: "buyResale", listing: offer.id, price: offer.price })} />
		{/key}
	{/if}
{/key}

<style>
	.item { max-width: 58rem; --muted: #b6b3c1; }
	.item :global(fa.text-neutral-600:not(:hover)), .item :global(.text-neutral-5:not(:hover)) { color: #9896a3; }
	:global(main:has(> .ctnr.item)) { padding-top: 22px; }
	.description p { padding-bottom: 0; }
	.description :global(audio) { display: block; margin-top: 12px; }
	.path { color: var(--muted); font-size: 14px; padding-bottom: 16px; min-height: 40px; }
	.path a { color: #c6adff; text-decoration: none; }
	.path .category, .path .settings { color: inherit; }
	.path a:hover { color: white; }
	.hero { display: grid; grid-template-columns: 39% minmax(0, 1fr); gap: 2rem; padding-bottom: 2.25rem; }
	.details {
		display: grid;
		align-content: start;
		align-items: start;
		grid-template-columns: minmax(0, 1fr) minmax(10.5rem, max-content);
		gap: 1.35rem 1.15rem;
		padding-top: 1.1rem;
		overflow-wrap: anywhere;
	}
	h1 { font-size: 1.84rem; font-weight: 710; line-height: 1.14; letter-spacing: -.046em; text-wrap: balance; }
	.creator { padding-top: .6rem; color: var(--muted); font-size: 15px; }
	.description {
		grid-column: 1/-1;
		min-width: 0;
		color: #dedce5;
		font-size: .96rem;
		line-height: 1.52;
		padding-bottom: 1.1rem;
		border-bottom: 1px solid var(--accent2);
	}
	.stats { display: flex; grid-column: 1/-1; flex-wrap: wrap; gap: 1rem 3rem; }
	.stats > :global(div) { display: grid; gap: 4px; color: var(--muted); font-size: 14px; font-weight: 450; }
	.stats strong, .stats :global(h2) { color: var(--light-text); font-weight: 620; font-size: 1rem; }
	small { color: var(--muted); font-size: .88rem; font-weight: 450; }
	@media (max-width: 767px) {
		.hero { grid-template-columns: minmax(0, 1fr); gap: 1.28rem; padding-bottom: 1.65rem; }
		.details { grid-template-columns: minmax(0, 1fr) minmax(6.2rem, max-content); gap: 1.08rem .65rem; padding-top: 0; }
		.details.limited { grid-template-columns: minmax(0, 1fr) minmax(8.6rem, max-content); }
		h1 { font-size: 1.48rem; }
		.stats { column-gap: 2.25rem; }
	}
</style>
