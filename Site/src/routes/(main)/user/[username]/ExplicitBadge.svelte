<script lang="ts" module>
	import { m } from "#lib/paraglide/messages.js"
	import type { NoteSong } from "#lib/server/appleMusic.ts"

	export const songLabel = (song: NoteSong): string =>
		song.explicit ? `${song.title} · ${m.profile_music_explicit()}` : song.title
</script>

<span role="img" aria-label={m.profile_music_explicit()}>{m.profile_music_explicit_badge()}</span>

<style>
	span {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 14px;
		height: 14px;
		border-radius: var(--rounding-sm);
		background: #c4c4cc;
		color: #202025;
		font-size: 10px;
		font-weight: 800;
		line-height: 1;
		vertical-align: -0.15em;
	}
</style>
