<script lang="ts">
	import type { ResaleAction } from "economy/api"
	import { tick, untrack } from "svelte"
	import AudioPlayer from "#components/AudioPlayer.svelte"
	import Comment from "#components/Comment.svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import Head from "#components/Head.svelte"
	import LimitedBadge from "#components/LimitedBadge.svelte"
	import PostReply from "#components/PostReply.svelte"
	import RTV from "#components/RTV.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import User from "#components/User.svelte"
	import { formatDateTime, formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { canManageLimiteds } from "#lib/permissionLevels.ts"
	import { renderTypeOf } from "#lib/renderTypes.ts"
	import { tabLabel } from "#lib/tabLabel.ts"
	import { typeLabel } from "#lib/typeLabel.ts"
	import { encode } from "#lib/urlName.ts"
	import { failureOf, plainIssues } from "#lib/validate.ts"
	import { invalidateAll } from "$app/navigation"
	import { likeForm } from "../../../like.remote"
	import type { PageData } from "./$types"
	import { buyForm, commentForm, rerenderForm } from "./comments.remote"
	import Resellers from "./Resellers.svelte"
	import { resaleAction } from "./resale.remote"

	let replyingTo = $state("")
	let commentsCollapsed = $state({})

	const { data } = $props()

	const sale = $derived(data.asset.limited)
	const market = $derived(data.asset.resale)
	const best = $derived(market?.offers[0])
	const showResellLink = $derived(market && data.owned && !market.offers.some(offer => offer.mine))
	const bestToBuy = $derived(market?.offers.find(offer => !offer.mine && offer.price === best?.price))
	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	let selected = $state<Offer>()
	let selectedAsset = $state<number>()
	let confirmation = $state<HTMLDivElement>()
	let pending = $state(false)
	let message = $state("")
	let failed = $state(false)

	function buy(offer: Offer): void {
		selectedAsset = data.asset.id
		selected = offer
		confirmation?.showPopover()
	}

	async function submit(serial: number, change: ResaleAction): Promise<void> {
		if (pending) return
		pending = true
		message = ""
		failed = false
		confirmation?.hidePopover()
		try {
			const result = await resaleAction({ change, id: data.asset.id, serial })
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
		} finally {
			pending = false
			await invalidateAll()
		}
	}

	$effect(() => {
		const deadline = data.asset.forSale ? sale?.Deadline ?? 0 : market?.canSell ? 0 : market?.opensAt ?? 0
		if (!deadline || data.asset.visibility !== "Visible") return
		const delay = deadline - data.asset.checkedAt
		const timer = setTimeout(() => invalidateAll(), Math.min(Math.max(delay, 100), 2_147_483_647))
		return () => clearTimeout(timer)
	})

	let { user } = $derived(data)
	let itsFree = $derived(data.asset.price === 0n) // IT'S FREEEEEEEEEEEEEE

	let comments = $derived(data.asset.comments)

	// SvelteKit submits the form key as the id field. All 3 schemas expect a string.
	const formId = $derived(String(data.asset.id))
	const commentFormFor = $derived(commentForm.for(formId))
	const buyFormFor = $derived(buyForm.for(formId))
	const rerenderFormFor = $derived(rerenderForm.for(formId))
	// Kept while the page shows the same asset, even if its data is reloaded, so trying again after an unconfirmed purchase can't charge twice
	const purchaseId = $derived(formId && untrack(() => data.purchaseId))
	const buying = $derived(buyFormFor.pending > 0)
	const purchaseError = $derived(
		plainIssues(buyFormFor.fields.allIssues())[0]?.message ?? failureOf(buyFormFor.result)
	)
</script>

<Head name={data.siteName} title={data.asset.name} />

{#snippet commentList()}
	{#if data.asset.visibility === "Visible"}
		<PostReply formData={commentFormFor} />
	{/if}
	{#if comments.length > 0}
		{#each comments as comment, num}
			<Comment
				{likeForm}
				comment={comment}
				{num}
				bind:commentsCollapsed
				bind:replyingTo
				{user} />
		{/each}
	{:else}
		<h3 class="text-center pt-6">
			{m.asset_no_comments()}
		</h3>
	{/if}
{/snippet}

{#key data.asset.id}
{let tabData = $state(untrack(() => TabData(data.url, [
	"Comments",
	...(data.asset.limited ? ["Resellers"] : []),
	...(data.asset.items.length > 0 ? ["Package contents"] : []),
])))}
<div class="ctnr">
	<div class="flex <sm:flex-col">
		<div class="sm:pr-4 pb-4">
			<div class="relative w-full sm:w-80vw max-w-100">
				<img
					class={[
						"image block transition-opacity duration-300 aspect-1 w-full",
						{ "opacity-50": rerenderFormFor.pending > 0 }
					]}
					src={rerenderFormFor.result?.icon ||
						`/catalog/${data.asset.id}/${data.slug}/icon?v=${data.asset.iconVersion}`}
					alt={data.asset.name} />
				{#if data.asset.limited}<LimitedBadge large />{/if}
			</div>
		</div>
		<div class="light-text w-full">
			<div class="flex justify-between">
				<h1>{data.asset.name}</h1>

				<div class="flex flex-col items-center">
					{#if data.asset.isOwner || user.permissionLevel >= 4 || (data.asset.limited && canManageLimiteds(user.permissionLevel))}
						<div>
							<a
								aria-label={m.asset_settings_label()}
								href="/catalog/{data.asset
									.id}/{data.slug}/settings"
								class="btn btn-sm btn-secondary">
								<fa fa-sliders></fa>
							</a>
						</div>
					{/if}
					{#if user.permissionLevel >= 5 && renderTypeOf(data.asset.type) && data.asset.visibility !== "Moderated" && (data.asset.type !== 10 || data.asset.visibility === "Visible")}
						<EllipsisMenu class="pt-2" pad={false}>
							<ul class="p-2 rounded-3">
								<li class="rounded-2">
									<form {...rerenderFormFor}>
										<button
											class="btn accent-text pl-4 pr-0 text-start">
											<fa
												fa-arrows-rotate
												class="pr-2">
											</fa>
											<b>{m.place_thumbnail_rerender_button()}</b>
										</button>
									</form>
								</li>
							</ul>
						</EllipsisMenu>
					{/if}
				</div>
			</div>
			<div class="flex">
				<strong class="pr-2">{m.asset_by()}</strong>

				{#if data.owner}
					<User
						user={data.owner}
						size="1.5rem"
						full
						thin
						bg="accent" />
				{:else}
					<i>{m.asset_unknown_owner()}</i>
				{/if}
			</div>
			<p class="pt-2">
				{#if data.asset.description}
					{data.asset.description}
				{:else}
					<em>{m.asset_no_description()}</em>
				{/if}
			</p>

			{#if data.asset.type === 3 && data.asset.visibility !== "Moderated"}
				<AudioPlayer id={data.asset.id} name={data.asset.name} />
			{/if}

			<hr />
			<div class="flex flex-wrap pb-2">
				<div class="w-full md:w-1/3">
					<p class="pb-2">
						<strong>{formatNumber(data.sold)}</strong>
						{m.asset_sold()}
					</p>
					{#if sale && data.asset.forSale}
						<p>{m.limited_remaining({
							remaining: formatNumber(sale.Remaining),
							total: formatNumber(data.sold + BigInt(sale.Remaining))
						})}</p>
						{#if sale.Deadline}
							<p>{m.limited_until({ time: formatDateTime(sale.Deadline, undefined, "UTC") })}</p>
						{/if}
					{:else if sale && !sale.Remaining && !best}
						<strong>{m.limited_sold_out()}</strong>
					{/if}
					<p>
						<strong>{m.asset_type_heading()}</strong>
						{typeLabel(data.asset.type)}
					</p>
					{#if sale && data.asset.rtv != null}
						<RTV amount={data.asset.rtv} symbol={data.currencySymbol} />
					{/if}
				</div>
				<div class="w-full md:w-2/3 flex flex-row-reverse items-start">
					<div class={["card light-text p-4", { "min-w-52": best || !data.asset.forSale, "gap-2": best }]}>
						{#if best}
							<span class="flex justify-between gap-4">
								<strong>{m.limited_best_price()}</strong>
								<strong class="text-emerald-600">{#if itsFree}{m.toolbox_free()}{:else}{data.currencySymbol}{formatNumber(best.price)}{/if}</strong>
							</span>
							<button class="btn btn-success w-full text-xl font-bold" disabled={pending}
								onclick={() => {
									if (bestToBuy) return buy(bestToBuy)
									tabData.currentTab = "Resellers"
									message = m.limited_own_best()
									failed = false
								}}>
								{itsFree ? m.toolbox_get() : m.asset_buy_now()}
							</button>
						{:else if data.asset.forSale}
							{#if itsFree}
								<b class="pb-2">{m.toolbox_free()}</b>
							{:else}
								<span class="text-emerald-600">
									{data.currencySymbol}
									{formatNumber(data.asset.price)}
								</span>
							{/if}
							{#if !data.owned}
								<button
									popovertarget="buy"
									class="btn btn-success">
									<strong class="text-xl">
										{itsFree ? m.toolbox_get() : m.asset_buy_now()}
									</strong>
								</button>
							{:else}
								<strong
									class="btn btn-dark bg-a3 pointer-events-none text-xl">
									{m.toolbox_owned()}
								</strong>
							{/if}
						{:else}
							<button class="btn w-full disabled:bg-neutral-700 disabled:text-neutral-300 disabled:cursor-not-allowed" disabled>
								<strong class="text-xl">{m.catalog_offsale()}</strong>
							</button>
						{/if}
						{#if showResellLink}
							<a class={["text-sm text-center no-underline", !best && "pt-2"]} href="?tab=Resellers#your-copies"
								onclick={async event => {
									if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
									event.preventDefault()
									tabData.currentTab = "Resellers"
									await tick()
									document.getElementById("your-copies")?.focus()
								}}>
								{m.limited_resell_items()}
							</a>
						{/if}
					</div>
				</div>
			</div>
		</div>
	</div>

	{#if message}
		<p role="status" class={["pb-4", failed ? "text-red-500" : "text-emerald-600"]}>{message}</p>
	{/if}
	{#if market || data.asset.items.length > 0}
		<TabNav bind:tabData labelForTab={tabLabel} justify />

		<Tab bind:tabData class={{ "pb-32": comments.length > 0 }}>
			{@render commentList()}
		</Tab>

		<Tab bind:tabData>
			{#if market}
				<Resellers {market} {pending} {buy} {submit} assetName={data.asset.name} symbol={data.currencySymbol} />
			{:else}
			<div
				class="grid gap-4 grid-cols-2 xl:grid-cols-6 md:grid-cols-4 sm:grid-cols-3">
				{#each data.asset.items as item}
					{const itemUrl = $derived(`/catalog/${item.id}/${encode(item.name)}`)}
					<a
						href={itemUrl}
						class="contents-item card bg-a p-4 no-underline text-center"
						aria-label={item.name}>
						<div class="pb-4">
							<img
								src="{itemUrl}/icon?v={item.iconVersion}"
								loading="lazy"
								alt={item.name}
								class="w-85%" />
						</div>
						<span>{item.name}</span>
					</a>
				{/each}
			</div>
			{/if}
		</Tab>
	{:else}
		<section class={{ "pb-32": comments.length > 0 }}>
			<h2 class="text-xl pb-4">{m.asset_comments()}</h2>
			{@render commentList()}
		</section>
	{/if}
</div>

{#if market}
	<div bind:this={confirmation} popover="auto" class="light-text p-5 w-112 max-w-95vw">
		{#if selected && selectedAsset === data.asset.id}
			{const offer = $derived(selected)}
			<h3 class="text-lg font-bold pb-2">{m.asset_purchase_title({ name: data.asset.name })}</h3>
			{const details = $derived({
				serial: formatNumber(offer.serial),
				name: data.asset.name,
				seller: offer.seller?.username ?? m.asset_unknown_owner(),
			})}
			<p class="pb-4">{offer.price === 0 ? m.limited_get_confirm(details) : m.limited_buy_confirm({
				...details,
				price: formatNumber(offer.price),
				symbol: data.currencySymbol,
			})}</p>
			{#if offer.price > 0 && data.userBalance === undefined}
				<p>{m.economy_balance_unavailable()}</p>
			{:else if (data.userBalance ?? 0n) < BigInt(offer.price)}
				<p>{m.asset_insufficient_funds()}</p>
			{:else}
				<button class="btn btn-success" disabled={pending}
					onclick={() => submit(offer.serial, { action: "buyResale", listing: offer.id, price: offer.price })}>
					{offer.price === 0 ? m.toolbox_get() : m.asset_buy_now()}
				</button>
			{/if}
			<button class="btn btn-cancel btn-dark" onclick={() => confirmation?.hidePopover()}>{m.comment_cancel()}</button>
		{/if}
	</div>
{/if}
{#if data.asset.forSale && !data.owned && !best}
<div id="buy" class="light-text p-4 min-w-120" popover="auto">
	{#if itsFree || (data.userBalance !== undefined && data.userBalance >= data.asset.price)}
		<h3 class="text-lg font-bold">{m.asset_purchase_title({ name: data.asset.name })}</h3>
		<p class="pb-4">
			{#if itsFree}
				{m.asset_confirm_get({ name: data.asset.name })}
				<strong>{m.asset_free_question()}</strong>
			{:else}
				{m.asset_confirm_buy({
					name: data.asset.name,
					price: formatNumber(data.asset.price),
					symbol: data.currencySymbol,
				})}
			{/if}
		</p>

		{#if !buying && purchaseError}
			<p role="alert" class="text-red-500">{purchaseError}</p>
		{/if}
		<form {...buyFormFor} class="inline">
			<input
				{...buyFormFor.fields.price.as(
					"hidden",
					data.asset.price.toString()
				)} />
			<input {...buyFormFor.fields.purchaseId.as("hidden", purchaseId)} />
			<button type="submit" class="btn btn-success" disabled={buying}>
				{buying ? m.common_working() : itsFree ? m.toolbox_get() : m.asset_buy_now()}
			</button>
		</form>
		<button
			popovertarget="buy"
			popovertargetaction="hide"
			class="btn btn-dark ml-2">
			{data.noText}
		</button>
	{:else}
		{#if data.userBalance === undefined}
			<h3 class="text-lg font-bold">{m.economy_balance_unavailable()}</h3>
		{:else}
			<h3 class="text-lg font-bold">{m.asset_insufficient_funds()}</h3>
			<span>
				{m.asset_not_enough({ symbol: data.currencySymbol })}
			</span>
			<p>
				{m.asset_need_before()} <strong>
					{formatNumber(data.asset.price - data.userBalance)}
				</strong>
				{m.asset_need_after()}
			</p>
		{/if}

		<button
			popovertarget="buy"
			popovertargetaction="hide"
			class="btn btn-dark">
			{data.failText}
		</button>
	{/if}
</div>
{/if}
{/key}

<style>
	.image {
		background: var(--accent1);
		background-image: linear-gradient(
				45deg,
				var(--darker) 25%,
				transparent 25%,
				transparent 75%,
				var(--darker) 75%
			),
			linear-gradient(
				45deg,
				var(--darker) 25%,
				transparent 25%,
				transparent 75%,
				var(--darker) 75%
			);
		background-size: 20px 20px;
		background-position:
			0 0,
			10px 10px;
	}

	.contents-item {
		border: 1px solid var(--accent2);
		transition: 0.3s;
		&:hover {
			background: var(--darker) !important;
		}
	}
</style>
