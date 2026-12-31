<script lang="ts">
	import { tick } from "svelte"
	import SearchInput from "#components/SearchInput.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { NoteSong } from "#lib/server/appleMusic.ts"
	import ExplicitBadge, { songLabel } from "./ExplicitBadge.svelte"
	import MusicCredit from "./MusicCredit.svelte"
	import NotePlayButton from "./NotePlayButton.svelte"
	import { animateNoteEntry } from "./noteMotion.ts"
	import type { NotePlayer } from "./notePlayer.svelte.ts"
	import { searchNoteSongs } from "./profile.remote.ts"
	import SongCover from "./SongCover.svelte"

	let { song = $bindable(), searching = $bindable(), player }: {
		song?: NoteSong
		searching: boolean
		player: NotePlayer
	} = $props()

	let term = $state("")
	let busy = $state(false)
	let results = $state<NoteSong[] | null>()
	let selectedRow: HTMLDivElement | undefined = $state()
	let searchInput = $state<HTMLInputElement>()

	$effect(() => {
		searchInput?.focus()
	})

	async function choose(next?: NoteSong): Promise<void> {
		player.stop()
		song = next
		term = ""
		searching = false
		if (!next) return
		await tick()
		animateNoteEntry(selectedRow)
	}

	$effect(() => {
		const text = term.trim()
		results = undefined
		busy = false
		if (!searching || !text) return
		let cancelled = false
		const timer = setTimeout(async () => {
			busy = true
			const matches = await searchNoteSongs(text).catch(() => null)
			if (cancelled) return
			results = matches
			busy = false
		}, 450)
		return () => {
			cancelled = true
			clearTimeout(timer)
		}
	})
</script>

{#snippet details(item: NoteSong)}
	<SongCover artwork={item.artwork} />
	<span class="grid min-w-0 gap-0.5">
		<span class="flex min-w-0 items-center gap-1.5">
			<strong class="truncate">{item.title}</strong>
			{#if item.explicit}<ExplicitBadge />{/if}
		</span>
		<span class="artist truncate">{item.artist}</span>
	</span>
{/snippet}

<div class="grid grid-cols-1 gap-2">
	{#if song}
		<div class="row" bind:this={selectedRow}>
			<NotePlayButton {song} {player} />
			<a class="details" href={song.url} target="_blank" rel="noreferrer" aria-label="{m.profile_music_apple()} · {songLabel(song)}">
				{@render details(song)}
			</a>
			<button class="icon" type="button" aria-label={m.profile_music_remove()} onclick={() => choose()}>
				<fa fa-xmark aria-hidden="true"></fa>
			</button>
		</div>
	{/if}
	{#if searching}
		<SearchInput bind:element={searchInput} type="text" class="bg-background" bind:value={term} maxlength={100}
			label={m.profile_music_search()}
			oninput={() => player.stop()} onkeydown={event => {
				if (event.key === "Enter" && !event.isComposing) event.preventDefault()
			}} />
		<div role="status">
			{#if busy}
				{m.profile_music_searching()}
			{:else if results === null}
				{m.profile_music_error()}
			{:else if results?.length === 0}
				{m.profile_music_empty()}
			{/if}
		</div>
		{#if !busy && results?.length}
			<div class="results">
				{#each results as item (item.id)}
					<div class="row">
						<NotePlayButton song={item} {player} />
						<button class="details" type="button" aria-label={m.profile_music_select({ song: songLabel(item), artist: item.artist })} onclick={() => choose(item)}>
							{@render details(item)}
						</button>
						<a class="icon" href={item.url} target="_blank" rel="noreferrer" aria-label="{m.profile_music_apple()} · {songLabel(item)}">
							<fa fa-arrow-up-right-from-square aria-hidden="true"></fa>
						</a>
					</div>
				{/each}
			</div>
		{/if}
	{/if}
	{#if song || (searching && results?.length)}
		<MusicCredit />
	{/if}
</div>

<style>
	button, a { background: none; border: none; color: inherit; cursor: pointer; text-decoration: none; }
	.results { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; max-height: min(232px, 32dvh); overflow-y: auto; overscroll-behavior: contain; }
	.row { display: grid; align-items: center; grid-template-columns: 44px minmax(0, 1fr) 44px; background: var(--background); border-radius: var(--rounding-md); }
	.icon { display: grid; place-items: center; width: 44px; height: 44px; }
	.details { display: grid; grid-template-columns: 40px minmax(0, 1fr); align-items: center; gap: 10px; text-align: left; padding: 7px 0; font-size: 14px; }
	.artist, [role="status"] { color: var(--muted); font-size: 13px; }
	button:hover, a:hover { color: var(--link); }
	[role="status"]:empty { display: none; }
</style>
