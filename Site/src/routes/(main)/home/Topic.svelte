<script lang="ts">
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	const { topic }: { topic: PageData["topics"][number] } = $props()
</script>

<a class="topic" href="/comment/{topic.id}">
	<span>{topic.category}</span>
	<strong>{topic.currentContent}</strong>
	<div class="by">
		<User user={topic.author} image size="1.5rem" />
		<span>{topic.author.username}</span>
		<fa class="fa-messages" aria-label={m.home_replies()}></fa>
		{formatNumber(topic.replies)}
	</div>
</a>

<style>
	.topic { text-decoration: none; display: grid; gap: 7px; padding: 16px; color: var(--light-text); }
	.topic:global(:not(:first-child)) { border-top: 1px solid #302f38; }
	.topic > span { font-size: 13px; color: var(--link); }
	.topic strong { display: -webkit-box; line-clamp: 2; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 16px; font-weight: 570; line-height: 1.35; overflow-wrap: anywhere; }
	.topic > span, .by span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.by { display: flex; align-items: center; gap: 8px; padding-top: 4px; color: var(--muted); font-size: 13px; }
	.by span { flex: 1; }
	@media (max-width: 1023px) {
		.topic, .topic:global(:not(:first-child)) {
			width: 79%;
			min-height: 140px;
			grid-template-rows: auto 1fr auto;
			border: 1px solid #2b2931;
			border-radius: var(--rounding-lg);
			background: var(--panel);
		}
		.topic:only-child { width: 100%; }
	}
	/* Last, as the small-screen background is just as specific */
	.topic:hover { background: #282331; color: white; }
</style>
