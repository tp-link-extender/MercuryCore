<script lang="ts">
	
	import type { TransferWithID } from "economy/economy"
	import type { Items } from "economy/items"
	import { type Owner as EconOwner, User as EconUser } from "economy/types"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import {
		itemLabel,
		nameOf,
		type OwnerData,
		orientTransfer,
	} from "#lib/economy.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"

	const {
		transfer: transaction,
		ownerData,
		currencySymbol
	}: {
		transfer: TransferWithID
		ownerData: OwnerData
		currencySymbol: string
	} = $props()

	// oriented so the From side sends the Sent items, which is how minted items show as Minted
	let { Send0, Send1 } = $derived(orientTransfer(transaction.Transfer))
	let sender0 = $derived(Send0.Owner)
	let sender1 = $derived(Send1.Owner)
	let time = $derived(transaction.ID.Time())
</script>

{#snippet owner(o: EconOwner | null, empty: string)}
	{#if o === null}
		<i>{empty}</i>
	{:else if o instanceof EconUser}
		{const u = $derived(ownerData.users[o.ID])}
		{#if u}
			<User user={u} full thin size="2.5rem" bg="accent" />
		{:else}
			<i {@attach tooltip} data-tooltip={o.ID}>{m.transaction_unknown_user()}</i>
		{/if}
	{:else}
		<span>{nameOf(o, ownerData)}</span>
	{/if}
{/snippet}

{#snippet items(is: Items)}
	{#if is.One.Empty() && is.Many.Empty()}
		<span>—</span>
	{/if}

	{#each is.One as i}
		<div>{itemLabel(i, null, ownerData, currencySymbol)}</div>
	{/each}

	{#each is.Many as [i, qty]}
		<div>{itemLabel(i, qty, ownerData, currencySymbol)}</div>
	{/each}
{/snippet}

<!-- From -->
<td>
	{@render owner(sender0, m.transaction_minted())}
</td>

<!-- Sent -->
<td>
	{@render items(Send0.Items)}
</td>

<!-- Time -->
<td>
	<small class="tnum">
		<Time date={time} />
	</small>
</td>

<!-- Received -->
<td class={{ empty: Send1.Items.One.Empty() && Send1.Items.Many.Empty() }}>
	{@render items(Send1.Items)}
</td>

<!-- To -->
<td>
	{@render owner(sender1, m.transaction_nobody())}
</td>

<style>
	td {
		height: 3.5rem;
	}

	.tnum {
		font-feature-settings: "cv03", "cv04", "cv08", "cv09", "tnum";
	}
</style>
