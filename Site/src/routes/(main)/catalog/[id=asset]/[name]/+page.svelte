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
	import { invalidateAll } from "$app/navigation"
	import { likeForm } from "../../../like.remote"
	import type { PageData } from "./$types"
	import BuyAsset from "./BuyAsset.svelte"
	import ConfirmResale from "./ConfirmResale.svelte"
	import { commentForm, rerenderForm } from "./comments.remote"
	import PackageContents from "./PackageContents.svelte"
	import PriceCard from "./PriceCard.svelte"
	import Resellers from "./Resellers.svelte"
	import { resaleAction } from "./resale.remote"

	let replyingTo = $state("")
	let commentsCollapsed = $state({})

	const { data } = $props()

	const sale = $derived(data.asset.limited)
	const market = $derived(data.asset.resale)
	const best = $derived(market?.offers[0])
	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	let confirmation = $state<ConfirmResale>()
	let pending = $state(false)
	let message = $state("")
	let failed = $state(false)

	const buy = (offer: Offer): void => confirmation?.open(offer)

	async function submit(serial: number, change: ResaleAction): Promise<void> {
		if (pending) return
		pending = true
		message = ""
		failed = false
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

	let comments = $derived(data.asset.comments)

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
						"checkerboard block transition-opacity duration-300 aspect-1 w-full",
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
					<PriceCard {data} {pending} {buy}
						onownbest={() => {
							tabData.currentTab = "Resellers"
							message = m.limited_own_best()
							failed = false
						}}
						onresell={async () => {
							tabData.currentTab = "Resellers"
							await tick()
							document.getElementById("your-copies")?.focus()
						}} />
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
				<PackageContents items={data.asset.items} />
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
	<ConfirmResale bind:this={confirmation} assetName={data.asset.name} balance={data.userBalance} symbol={data.currencySymbol}
		{pending} onconfirm={offer => submit(offer.serial, { action: "buyResale", listing: offer.id, price: offer.price })} />
{/if}
{#if data.asset.forSale && !data.owned && !best}
	<BuyAsset {data} {purchaseId} />
{/if}
{/key}
