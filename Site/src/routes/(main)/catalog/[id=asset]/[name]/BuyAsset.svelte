<script lang="ts">
	import Emphasised from "#components/Emphasised.svelte"
	import Modal from "#components/Modal.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { failureOf, plainIssues } from "#lib/validate.ts"
	import type { PageData } from "./$types"
	import { buyForm } from "./comments.remote"

	type Offer = NonNullable<PageData["asset"]["resale"]>["offers"][number]
	const { data, purchaseId, onresale }: {
		data: PageData
		purchaseId: string
		onresale(offer: Offer): void
	} = $props()

	let modal: Modal
	let selected = $state<Offer>()
	const price = $derived(selected ? BigInt(selected.price) : data.asset.price)
	const itsFree = $derived(price === 0n)
	const affordable = $derived(itsFree || (data.userBalance !== undefined && data.userBalance >= price))
	const title = $derived(itsFree ? m.asset_get_title({ name: data.asset.name }) : m.asset_purchase_title({ name: data.asset.name }))
	const buyFormFor = $derived(buyForm.for(String(data.asset.id)))
	const buying = $derived(buyFormFor.pending > 0)
	const purchaseError = $derived(
		plainIssues(buyFormFor.fields.allIssues())[0]?.message ?? failureOf(buyFormFor.result)
	)

	export function open(offer?: Offer): void {
		selected = offer
		modal.open()
	}
</script>

<Modal bind:this={modal} {title} locked={buying}>
	<p class="break-words pb-0">
		{#if selected}
			{const details = $derived({
				serial: formatNumber(selected.serial),
				seller: selected.seller?.username ?? m.asset_unknown_owner(),
			})}
			<Emphasised message={itsFree ? m.limited_get_confirm(details) : m.limited_buy_confirm({
				...details, price: formatNumber(price), symbol: data.currencySymbol,
			})} boldClass={itsFree ? undefined : "last:text-emerald-600 last:whitespace-nowrap"} />
		{:else if itsFree}
			{m.asset_confirm_get()}
		{:else}
			<Emphasised message={m.asset_confirm_buy({
				price: formatNumber(price), symbol: data.currencySymbol,
			})} boldClass="text-emerald-600 whitespace-nowrap" />
		{/if}
	</p>
	{#if !affordable}
		<p role="alert" class="text-red-300 pb-0">
			{#if data.userBalance === undefined}
				{m.economy_balance_unavailable()}
			{:else}
				{m.asset_insufficient_funds()}.
				{m.asset_need_more({ amount: formatNumber(price - data.userBalance), symbol: data.currencySymbol })}
			{/if}
		</p>
	{:else if !selected && !buying && purchaseError}
		<p role="alert" class="text-red-300 pb-0">{purchaseError}</p>
	{/if}
	<div class="flex flex-wrap justify-end gap-2">
		<button class="btn btn-cancel btn-dark" disabled={buying} onclick={() => modal.close()}>
			{m.comment_cancel()}
		</button>
		{#if affordable}
			{#if selected}
				<button class="btn btn-success" onclick={() => {
					if (!selected) return
					modal.close()
					onresale(selected)
				}}>
					{itsFree ? m.toolbox_get() : m.asset_buy_now()}
				</button>
			{:else}
				<form {...buyFormFor}>
					<input {...buyFormFor.fields.price.as("hidden", price.toString())} />
					<input {...buyFormFor.fields.purchaseId.as("hidden", purchaseId)} />
					<button type="submit" class="btn btn-success" disabled={buying}>
						{buying ? m.common_working() : itsFree ? m.toolbox_get() : m.asset_buy_now()}
					</button>
				</form>
			{/if}
		{/if}
	</div>
</Modal>
