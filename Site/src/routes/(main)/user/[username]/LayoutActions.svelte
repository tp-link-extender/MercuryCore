<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { saveLayout } from "./profile.remote.ts"
	import { type BannerChange, type Layout, resetOrder } from "./profileLayout.ts"

	const { layout, resolved, bannerChange, mobile, onreset, onclose }: {
		layout: Layout
		/** The layout as arranged on screen, which is the one that gets saved. */
		resolved: Layout
		bannerChange?: BannerChange
		mobile: boolean
		onreset(layout: Layout): void
		/** Called after saving or cancelling. */
		onclose(): void
	} = $props()
	const reset = $derived(resetOrder(layout, mobile))
</script>

<form enctype="multipart/form-data" {...saveLayout.enhance(async ({ submit }) => {
	if (await submit()) onclose()
})}>
	<input {...saveLayout.fields.layout.as("hidden", JSON.stringify(resolved))} />
	{#if bannerChange?.kind === "upload"}
		<input hidden type="file" name={saveLayout.fields.banner.as("file").name} files={bannerChange.files} />
	{:else if bannerChange}
		<input {...saveLayout.fields.place.as("hidden", bannerChange.kind === "place" ? String(bannerChange.id) : "default")} />
	{/if}
	{#if mobile}
		<div class="mobile-order">
			<strong>{m.profile_mobile_layout()}</strong>
			{#if !layout.mobile}<span>{m.profile_follows_desktop()}</span>{/if}
		</div>
	{/if}
	{#if !mobile || layout.mobile}
		<button type="button" class="reset" aria-label={mobile ? m.profile_sync() : m.profile_reset()}
			{@attach tooltip} disabled={!!saveLayout.pending || reset === layout} onclick={() => onreset(reset)}>
			<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
				<path d="M3 4v6h6 M3 10a9 9 0 1 1 2 8" />
			</svg>
			{#if mobile}{m.profile_sync()}{/if}
		</button>
	{/if}
	<button type="button" class="btn btn-cancel btn-tertiary" disabled={!!saveLayout.pending} onclick={onclose}>{m.profile_cancel()}</button>
	<button type="submit" class="btn btn-primary" disabled={!!saveLayout.pending}>{m.account_save_changes()}</button>
</form>

<style>
	form { display: flex; align-items: center; gap: 9px; width: 100%; }
	.btn { white-space: nowrap; }
	.reset { display: grid; place-items: center; width: 42px; height: 42px; flex: none; color: var(--link); background: none; border: 0; border-radius: var(--rounding); cursor: pointer; }
	.reset:enabled:hover { background: #262033; }
	.reset:disabled { opacity: .45; cursor: default; }
	@media (max-width: 1023px) {
		.btn { flex: 1; padding-inline: 6px; }
	}
	@media (max-width: 767px) {
		form { display: grid; grid-template-columns: 1fr 1.35fr; row-gap: 5px; }
		.mobile-order { display: flex; align-items: center; justify-content: space-between; gap: 6px; grid-column: 1 / -1; grid-row: 1; min-height: 44px; }
		.mobile-order span { font-size: 13px; color: var(--muted); }
		.reset { grid-column: 2; grid-row: 1; justify-self: end; width: auto; height: 44px; display: flex; align-items: center; gap: 6px; font-size: 14px; }
	}
</style>
