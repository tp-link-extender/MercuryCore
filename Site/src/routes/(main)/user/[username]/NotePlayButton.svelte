<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import type { NoteSong } from "#lib/server/appleMusic.ts"
	import { songLabel } from "./ExplicitBadge.svelte"
	import type { NotePlayer } from "./notePlayer.svelte.ts"

	const { song, player }: { song: NoteSong; player: NotePlayer } = $props()
	const current = $derived(player.isCurrent(song))
	const running = $derived(player.isRunning(song))
	const label = $derived({ artist: song.artist, song: songLabel(song) })
</script>

<button type="button" class="play" onclick={() => player.toggle(song)}
	aria-label={running ? m.profile_music_pause(label) : m.profile_music_play(label)}>
	<svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
		<g fill="none" stroke-width="2" transform="rotate(-90 14 14)">
			<circle cx="14" cy="14" r="12.5" stroke="currentColor" stroke-opacity="0.2" />
			{#if current}
				<circle cx="14" cy="14" r="12.5" stroke="var(--link)" pathLength="100"
					stroke-dasharray="100" stroke-dashoffset={100 * (1 - player.progress)} class={{ active: running }} />
			{/if}
		</g>
		{#if running}
			<rect x="10" y="9" width="3" height="10" rx="0.75" />
			<rect x="15" y="9" width="3" height="10" rx="0.75" />
		{:else}
			<path d="M10.5 9.5a.75.75 0 0 1 1.125-.65l7.5 4.5a.75.75 0 0 1 0 1.3l-7.5 4.5a.75.75 0 0 1-1.125-.65Z" />
		{/if}
	</svg>
</button>
{#if current}
	<progress class="sr-only" value={player.progress} max="1" aria-label={m.profile_music_progress(label)}></progress>
{/if}

<style>
	.play { position: relative; display: grid; justify-self: center; flex: none; padding: 0; background: none; border: none; border-radius: 50%; color: white; cursor: pointer; }
	.play::after { content: ""; position: absolute; inset: -8px; }
	@media (prefers-reduced-motion: no-preference) {
		.play circle.active { transition: stroke-dashoffset 250ms linear; }
	}
</style>
