<script lang="ts">
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	const { status }: { status: PageData["feed"][number] } = $props()
</script>

<article>
	<div class="flex flex-wrap items-center justify-between gap-2">
		<User user={status.author} size="2rem" full bg="darker" />
		<small><Time date={status.created} /></small>
	</div>
	<a href="/comment/{status.id}" class="flex flex-wrap justify-between items-center gap-2 no-underline">
		<p>{status.currentContent}</p>
		{#if status.replies > 0}
			<small>
				<fa class="fa-messages" aria-label={m.home_replies()}></fa>
				{formatNumber(status.replies)}
			</small>
		{/if}
	</a>
</article>

<style>
	article {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 9px;
		border: 1px solid #29282f;
		border-radius: var(--rounding-md);
		background: var(--panel);
		padding: 16px 18px;
	}
	article :global(.font-bold) { font-weight: 580; padding-left: 11px; overflow-wrap: anywhere; }
	p {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		/* A single cluster of combining characters can be wider than the card and cannot wrap. */
		max-width: 100%;
		overflow-x: auto;
		padding: 0;
		color: #e3e1e9;
	}
	a:hover p { color: white; }
	small { color: var(--muted); font-size: 13px; }
	@media (max-width: 1023px) {
		article { padding: 13px 14px; }
		small { font-size: 12px; }
	}
</style>
