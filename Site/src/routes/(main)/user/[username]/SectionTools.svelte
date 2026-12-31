<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import ColumnsIcon from "./ColumnsIcon.svelte"
	import { saveLayout } from "./profile.remote.ts"
	import { canHide, canPair, type Section } from "./profileLayout.ts"

	const { section, title, hidden, mobile, onhide, onchange, onremove }: {
		section: Section
		title: string
		hidden: boolean
		mobile: boolean
		onhide(): void
		/** Absent when there are no games to feature. */
		onchange?(): void
		onremove(): void
	} = $props()
</script>

{#if !mobile && canPair(section)}
	<span class="indicator" role="img" aria-label={m.profile_align_hint()} {@attach tooltip}><ColumnsIcon /></span>
{/if}
{#if canHide(section)}
	<button aria-label={hidden ? m.profile_show({ section: title }) : m.profile_hide({ section: title })}
		{@attach tooltip} onclick={onhide}>
		<fa class={hidden ? "fa-eye-slash" : "fa-eye"} aria-hidden="true"></fa>
	</button>
	{#if section === "featuredGame"}
		{#if onchange}
			<button aria-label={m.profile_featured_change()} aria-haspopup="dialog" disabled={!!saveLayout.pending}
				{@attach tooltip} onclick={onchange}>
				<fa fa-pencil aria-hidden="true"></fa>
			</button>
		{/if}
		<button aria-label={m.profile_featured_remove()} disabled={!!saveLayout.pending}
			{@attach tooltip} onclick={onremove}>
			<fa fa-trash aria-hidden="true"></fa>
		</button>
	{/if}
{/if}

<style>
	.indicator { display: grid; place-items: center; width: 22px; height: 28px; color: var(--link); }
	button { display: grid; place-items: center; position: relative; width: 29px; height: 34px; flex: none; border: 0; padding: 0; background: none; color: var(--muted); cursor: pointer; }
	button:hover { color: var(--link); }
	button::after { content: ""; position: absolute; inset: -5px -4px; }
	@media (max-width: 767px) {
		button { width: 32px; height: 38px; }
		button::after { inset: -3px; }
	}
</style>
