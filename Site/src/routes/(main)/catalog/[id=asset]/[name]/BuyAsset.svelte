<script lang="ts">
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { failureOf, plainIssues } from "#lib/validate.ts"
	import type { PageData } from "./$types"
	import { buyForm } from "./comments.remote"

	const { data, purchaseId }: {
		data: PageData
		purchaseId: string
	} = $props()

	const itsFree = $derived(data.asset.price === 0n) // IT'S FREEEEEEEEEEEEEE
	const buyFormFor = $derived(buyForm.for(String(data.asset.id)))
	const buying = $derived(buyFormFor.pending > 0)
	const purchaseError = $derived(
		plainIssues(buyFormFor.fields.allIssues())[0]?.message ?? failureOf(buyFormFor.result)
	)
</script>

<!-- Opened by the buy button in PriceCard -->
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
