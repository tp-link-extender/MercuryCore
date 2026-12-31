<script lang="ts">
	import ModelPreview from "#components/ModelPreview.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import AvatarItem from "./AvatarItem.svelte"
	import type { Asset } from "./wardrobe.ts"

	const { image, model, wearing, busy, message, select, onregenerate, onclear }: {
		image: string
		model?: string
		wearing: Asset[]
		busy: boolean
		/** Why the last change failed. */
		message: string
		select(asset: Asset): void
		onregenerate(): void
		onclear(): void
	} = $props()
</script>

<section aria-label={m.asset_your_character()}>
	<ModelPreview {image} {model} alt={m.asset_your_character()} {busy} />
	<button class="regenerate" disabled={busy} onclick={onregenerate}>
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
				onclick={onclear}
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

<style>
	section {
		min-width: 0;
	}
	h2 span {
		color: #bbb8c6;
		font-size: 15px;
		font-weight: 500;
		padding-inline-start: 6px;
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
		border-radius: var(--rounding);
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
	.thumbs {
		display: grid;
		align-items: start;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 10px;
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
	@media (min-width: 768px) and (max-width: 900px) {
		.clear {
			font-size: 13px;
			white-space: nowrap;
		}
		.thumbs {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (max-width: 767px) {
		.regenerate {
			margin-top: 10px;
			min-height: 44px;
			font-size: 14px;
		}
		.thumbs {
			grid-template-columns: repeat(6, minmax(0, 1fr));
			gap: 8px;
		}
	}
</style>
