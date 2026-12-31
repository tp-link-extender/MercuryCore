<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import type { UserWithNote } from "#lib/server/db/social.ts"
	import ExplicitBadge, { songLabel } from "./ExplicitBadge.svelte"
	import MusicCredit from "./MusicCredit.svelte"
	import NotePlayButton from "./NotePlayButton.svelte"
	import type { NotePlayer } from "./notePlayer.svelte.ts"
	import SongCover from "./SongCover.svelte"

	const { note, player, onedit }: {
		note: NonNullable<UserWithNote["note"]>
		player: NotePlayer
		/** Absent when the note belongs to someone else. */
		onedit?(): void
	} = $props()
	const song = $derived(note.song)
</script>

{#if song}
	<div class="song">
		<SongCover artwork={song.artwork} size={80} />
		<div class="track">
			<NotePlayButton {song} {player} />
			<a href={song.url} target="_blank" rel="noreferrer" aria-label="{m.profile_music_apple()} · {songLabel(song)} - {song.artist}">
				<strong>{song.title}</strong>{#if song.explicit}&nbsp;<ExplicitBadge />{/if} - {song.artist}
			</a>
		</div>
		<MusicCredit />
	</div>
{/if}
{#if note.text}<p class="text-center"><q>{note.text}</q></p>{/if}
{#if onedit}
	<button type="button" class="btn btn-primary justify-self-end" onclick={onedit}>{m.profile_note_edit()}</button>
{/if}

<style>
	.song { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 12px; }
	.track { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; font-size: 15px; line-height: 1.4; }
	a { color: var(--muted); text-decoration: none; overflow-wrap: anywhere; }
	a:hover { text-decoration: underline; }
	strong { font-size: inherit; font-weight: 600; color: var(--light-text); }
	p { padding: 0; font-size: 1rem; font-weight: 400; overflow-wrap: anywhere; white-space: pre-wrap; line-height: 1.5; }
	.btn { min-height: 44px; }
</style>
