<script lang="ts">
	import { untrack } from "svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { NoteSong } from "#lib/server/appleMusic.ts"
	import type { UserWithNote } from "#lib/server/db/social.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import NoteMusic from "./NoteMusic.svelte"
	import type { NotePlayer } from "./notePlayer.svelte.ts"
	import { saveNote } from "./profile.remote.ts"

	const { note, player, onsaved }: {
		note: UserWithNote["note"]
		player: NotePlayer
		onsaved(): void
	} = $props()
	let input: HTMLTextAreaElement | undefined = $state()
	let selected = $state<NoteSong | undefined>(untrack(() => note?.song ?? undefined))
	let searching = $state(false)
	const draft = $derived(saveNote.fields.text.value() ?? "")
	const unchanged = $derived(draft.trim() === note?.text && selected?.id === note?.song?.id)

	export function focus(): void {
		input?.focus()
	}
</script>

<form class="grid grid-cols-1 gap-4" inert={!!saveNote.pending} {...saveNote.enhance(async ({ element, submit }) => {
	if (await submit() && element.isConnected) onsaved()
})}>
	<div class="composer">
		<textarea bind:this={input} {...saveNote.fields.text.as("text")} rows="3" maxlength="60"
			aria-label={m.profile_note()} placeholder={m.profile_note_placeholder()}></textarea>
		<div class="flex items-center justify-between pr-3">
			<button type="button" class="add-music" aria-label={m.profile_music_add()} aria-expanded={searching}
				{@attach tooltip} onclick={() => {
					player.stop()
					searching = !searching
				}}>
				<fa fa-music aria-hidden="true"></fa>
			</button>
			<output>{formatNumber(draft.length)} / {formatNumber(60)}</output>
		</div>
	</div>
	<input {...saveNote.fields.track.as("hidden", selected ? String(selected.id) : "")} />
	{#if searching || selected}
		<NoteMusic bind:song={selected} bind:searching {player} />
	{/if}
	<FormIssues formData={saveNote} />
	<div class="flex items-center justify-end gap-2 pt-1">
		{#if note}
			<button {...saveNote.fields.remove.as("submit", "yes")} class="delete" disabled={!!saveNote.pending}>{m.profile_note_delete()}</button>
			<div class="grow"></div>
		{/if}
		<button type="submit" class="btn btn-primary" disabled={!!saveNote.pending || (!draft.trim() && !selected) || draft.length > 60 || unchanged}>
			{m.profile_note_share()}
		</button>
	</div>
</form>

<style>
	.composer {
		border: 1px solid var(--accent3);
		border-radius: var(--rounding-lg);
		background: var(--background);
	}
	.composer:has(textarea:focus) { outline: 2px solid var(--link); outline-offset: 2px; }
	.composer textarea, .composer textarea:focus {
		resize: none;
		padding: 14px 14px 0;
		border: none;
		outline: none;
		box-shadow: none;
		background: transparent;
	}
	.add-music { display: grid; place-items: center; width: 44px; height: 38px; border: none; background: none; color: var(--muted); cursor: pointer; border-radius: var(--rounding); }
	.add-music:hover, .add-music[aria-expanded="true"] { color: var(--link); }
	output { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
	.delete { border: none; background: none; cursor: pointer; color: #ff999d; font-size: 14px; min-height: 44px; }
	.btn { min-height: 44px; }
	@media (max-width: 1023px) {
		.add-music { height: 44px; }
	}
</style>
