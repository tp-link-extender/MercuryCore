<script lang="ts">
	import { onDestroy, tick, untrack } from "svelte"
	import Modal from "#components/Modal.svelte"
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { UserWithNote } from "#lib/server/db/social.ts"
	import { songLabel } from "./ExplicitBadge.svelte"
	import NoteEditor from "./NoteEditor.svelte"
	import NoteReader from "./NoteReader.svelte"
	import { animateNoteEntry } from "./noteMotion.ts"
	import { NotePlayer } from "./notePlayer.svelte.ts"
	import { saveNote } from "./profile.remote.ts"
	import SongTitle from "./SongTitle.svelte"

	const { data, owner, compact = false, onexpire }: {
		data: UserWithNote
		owner: boolean
		compact?: boolean
		onexpire?(): void
	} = $props()
	let anchor: HTMLDivElement | undefined = $state()
	let modal: Modal | undefined = $state()
	let editor: NoteEditor | undefined = $state()
	let now = $state(Date.now())
	const remaining = $derived((data.note?.expires.getTime() ?? 0) - now)
	const note = $derived(remaining > 0 ? data.note : null)
	const minutes = $derived(Math.min(24 * 60, Math.ceil(remaining / 60_000)))
	const editTitle = $derived(note ? m.profile_note_edit() : m.profile_note_add())
	const song = $derived(note?.song)
	let mode = $state<"read" | "edit">()
	const player = new NotePlayer(() => {
		now = Date.now()
		return mode !== "read" || !!note
	})
	const active = $derived(song != null && mode === "read" && player.isRunning(song))

	onDestroy(() => player.stop())

	$effect(() => {
		if (!note) {
			if (mode === "read") modal?.close()
			if (mode !== "edit" || !owner) player.stop()
			if (data.note && onexpire) untrack(onexpire)
			return
		}
		const timer = setTimeout(() => {
			now = Date.now()
		}, Math.min(remaining, 60_000))
		return () => clearTimeout(timer)
	})

	function read(): void {
		now = Date.now()
		if (!note) return
		player.stop()
		mode = "read"
		modal?.open()
		if (song && modal?.isOpen()) player.toggle(song)
	}

	async function edit(): Promise<void> {
		if (!owner) return
		player.stop()
		now = Date.now()
		saveNote.fields.text.set(note?.text ?? "")
		mode = "edit"
		await tick()
		modal?.open()
		editor?.focus()
	}
</script>

{#if owner || note}
	<div class={["anchor", { compact }]} data-profile-note bind:this={anchor}>
		{const label = $derived([m.profile_note_read(), compact && data.username, song && songLabel(song), song?.artist, note?.text].filter(Boolean).join(" · "))}
		<button type="button" class={["bubble", { music: song }]} aria-haspopup="dialog"
			aria-label={note ? label : editTitle} onclick={note ? read : edit}>
			{#if song}
				<SongTitle title="{song.title} - {song.artist}" explicit={song.explicit} playing={active} />
			{/if}
			{#if !song || note?.text}<span class="caption">{note?.text ?? `+ ${editTitle}`}</span>{/if}
		</button>
		{#if owner && note}
			<button type="button" class="more" aria-haspopup="dialog" aria-label={editTitle} onclick={edit}>
				<fa fa-pencil aria-hidden="true"></fa>
			</button>
		{/if}
	</div>

	<Modal bind:this={modal} title={mode === "edit" ? editTitle : m.profile_note()} style="--modal-width: 416px; --modal-background: var(--accent)" onclose={() => {
		player.stop()
		mode = undefined
	}}>
		<div class="flex items-center gap-2.5">
			<User user={data} image size="38px" />
			<strong class="truncate grow">{data.username}</strong>
			<span class="duration shrink-0">
				{#if !note}
					{m.profile_note_duration()}
				{:else if minutes > 60}
					{m.profile_note_hours({ hours: formatNumber(Math.ceil(minutes / 60)) })}
				{:else}
					{m.profile_note_minutes({ minutes: formatNumber(minutes) })}
				{/if}
			</span>
		</div>
		{#if owner && mode === "edit"}
			<NoteEditor bind:this={editor} {note} {player} onsaved={() => {
				modal?.close()
				if (note) animateNoteEntry(anchor)
			}} />
		{:else if mode === "read" && note}
			<NoteReader {note} {player} onedit={owner ? edit : undefined} />
		{/if}
		{#if player.failed}<span role="alert" class="text-red-500">{m.profile_music_unavailable()}</span>{/if}
	</Modal>
{/if}

<style>
	.anchor {
		--bubble: #35353b;
		position: absolute;
		z-index: 3;
		bottom: calc(100% - 12px);
		left: 65%;
		width: max-content;
		max-width: 172px;
	}
	.bubble {
		position: relative;
		width: 100%;
		min-height: 44px;
		padding: 11px 16px;
		border: none;
		border-radius: 16px;
		background: var(--bubble);
		box-shadow: inset 0 0 0 1px #ffffff10, 0 4px 14px #0004;
		color: #fafafd;
		font-size: 16px;
		font-weight: 500;
		line-height: 1.35;
		text-align: center;
		letter-spacing: -.18px;
		cursor: pointer;
	}
	.music {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: center;
		justify-items: center;
		gap: 5px;
		font-size: 15px;
		font-weight: 400;
	}
	.more {
		position: absolute;
		right: calc(100% + 4px);
		top: 0;
		width: 36px;
		height: 36px;
		border: none;
		border-radius: 50%;
		background: var(--bubble);
		color: white;
		cursor: pointer;
		font-size: 13px;
	}
	.caption {
		display: -webkit-box;
		line-clamp: 3;
		-webkit-line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	.music .caption { line-clamp: 2; -webkit-line-clamp: 2; }
	.bubble::before, .bubble::after {
		content: "";
		position: absolute;
		background: var(--bubble);
		border-radius: 50%;
		box-shadow: 0 2px 3px #0002;
	}
	.bubble::before { width: 14px; height: 14px; bottom: -7px; left: 17px; }
	.bubble::after { width: 7px; height: 7px; bottom: -16px; left: 10px; }
	.anchor.compact {
		position: relative;
		inset: auto;
		min-width: 64px;
		max-width: calc(100% - 8px);
		padding-top: 3px;
		margin-bottom: -5px;
	}
	.compact .bubble { padding: 8px 10px; font-size: 14px; border-radius: 12px; }
	.compact .caption { line-clamp: 2; -webkit-line-clamp: 2; }
	.compact .bubble::before { left: calc(50% - 23px); }
	.compact .bubble::after { left: calc(50% - 10px); }
	strong { font-size: 15px; font-weight: 600; }
	.duration { color: var(--muted); font-size: 13px; }
	@media (max-width: 1023px) {
		.anchor { max-width: 160px; bottom: calc(100% - 6px); left: 59%; }
		.bubble { font-size: 15px; padding: 9px 14px; line-height: 1.3; }
		.music { font-size: 14px; }
		.more { width: 44px; height: 44px; }
		.bubble::before { left: 13px; width: 12px; height: 12px; }
		.bubble::after { left: 6px; width: 6px; height: 6px; }
	}
</style>
