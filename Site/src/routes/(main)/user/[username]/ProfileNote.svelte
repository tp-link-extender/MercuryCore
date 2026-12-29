<script lang="ts">
	import { onDestroy, tick, untrack } from "svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { NoteSong } from "#lib/server/appleMusic.ts"
	import type { UserWithNote } from "#lib/server/db/social.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import ExplicitBadge, { songLabel } from "./ExplicitBadge.svelte"
	import MusicCredit from "./MusicCredit.svelte"
	import NoteMusic from "./NoteMusic.svelte"
	import { animateNoteEntry } from "./noteMotion.ts"
	import { saveNote } from "./profile.remote.ts"
	import SongCover from "./SongCover.svelte"
	import SongTitle from "./SongTitle.svelte"

	const { data, owner, compact = false, onexpire }: {
		data: UserWithNote
		owner: boolean
		compact?: boolean
		onexpire?(): void
	} = $props()
	const titleId = $props.id()
	let anchor: HTMLDivElement | undefined = $state()
	let dialog: HTMLDialogElement | undefined = $state()
	let input: HTMLTextAreaElement | undefined = $state()
	let now = $state(Date.now())
	const remaining = $derived((data.note?.expires.getTime() ?? 0) - now)
	const note = $derived(remaining > 0 ? data.note : null)
	const minutes = $derived(Math.min(24 * 60, Math.ceil(remaining / 60_000)))
	const editTitle = $derived(note ? m.profile_note_edit() : m.profile_note_add())
	const draft = $derived(saveNote.fields.text.value() ?? "")
	const song = $derived(note?.song)
	let selected = $state<NoteSong>()
	let mode = $state<"read" | "edit">()
	let searching = $state(false)
	let player: HTMLAudioElement | undefined
	let playing = $state<number>()
	let paused = $state(false)
	let failed = $state(false)
	const previewSeconds = 30
	let duration = $state(previewSeconds)
	let elapsed = $state(0)
	const progress = $derived(elapsed / duration)
	const unchanged = $derived(draft.trim() === note?.text && selected?.id === song?.id)
	const active = $derived(song != null && playing === song.id && mode === "read" && !paused)

	function stop(): void {
		const audio = player
		player = undefined
		if (audio) {
			audio.pause()
			audio.removeAttribute("src")
			audio.load()
		}
		playing = undefined
		paused = false
		elapsed = 0
		duration = previewSeconds
		failed = false
	}

	function unavailable(audio: HTMLAudioElement): void {
		if (player !== audio) return
		stop()
		failed = true
	}

	function play(audio: HTMLAudioElement): void {
		paused = false
		audio.play().catch(error => {
			if (error?.name !== "AbortError") unavailable(audio)
		})
	}

	function toggle(item: NoteSong): void {
		now = Date.now()
		if (mode === "read" && !note) return
		if (player && playing === item.id) {
			if (paused) play(player)
			else {
				paused = true
				player.pause()
			}
			return
		}
		stop()
		const audio = new Audio(item.preview)
		audio.volume = 0.25
		player = audio
		playing = item.id
		function syncPaused(): void {
			if (player === audio) ({ paused } = audio)
		}
		audio.addEventListener("play", syncPaused)
		audio.addEventListener("pause", syncPaused)
		audio.addEventListener("durationchange", () => {
			if (player === audio && audio.duration > 0) duration = Math.min(audio.duration, previewSeconds)
		})
		audio.addEventListener("timeupdate", () => {
			if (player !== audio) return
			if (audio.currentTime >= duration) stop()
			else elapsed = audio.currentTime
		})
		audio.addEventListener("ended", () => {
			if (player === audio) stop()
		})
		audio.addEventListener("error", () => unavailable(audio))
		play(audio)
	}

	onDestroy(stop)

	$effect(() => {
		if (!note) {
			if (mode === "read") dialog?.close()
			if (mode !== "edit" || !owner) stop()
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
		stop()
		mode = "read"
		dialog?.showModal()
		if (song && dialog?.open) toggle(song)
	}

	async function edit(): Promise<void> {
		if (!owner) return
		stop()
		now = Date.now()
		selected = song ?? undefined
		saveNote.fields.text.set(note?.text ?? "")
		mode = "edit"
		await tick()
		if (!dialog?.open) dialog?.showModal()
		input?.focus()
	}

</script>

{#snippet preview(item: NoteSong)}
	{const current = $derived(playing === item.id)}
	{const running = $derived(current && !paused)}
	{const label = $derived({ song: songLabel(item), artist: item.artist })}
	<button type="button" class="play" onclick={() => toggle(item)}
		aria-label={running ? m.profile_music_pause(label) : m.profile_music_play(label)}>
		<svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true">
			<g fill="none" stroke-width="2" transform="rotate(-90 14 14)">
				<circle cx="14" cy="14" r="12.5" stroke="currentColor" stroke-opacity="0.2" />
				{#if current}
					<circle cx="14" cy="14" r="12.5" stroke="var(--link)" pathLength="100"
						stroke-dasharray="100" stroke-dashoffset={100 * (1 - progress)} class:active={running} />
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
		<progress class="sr-only" value={progress} max="1" aria-label={m.profile_music_progress(label)}></progress>
	{/if}
{/snippet}

{#if owner || note}
	<div class="anchor" class:compact data-profile-note bind:this={anchor}>
		{const label = $derived([m.profile_note_read(), compact && data.username, song && songLabel(song), song?.artist, note?.text].filter(Boolean).join(" · "))}
		<button type="button" class="bubble" class:music={!!song} aria-haspopup="dialog"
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

	<dialog bind:this={dialog} closedby="any" aria-labelledby={titleId} class="light-text" onclose={() => {
		stop()
		searching = false
		mode = undefined
	}}>
		<div class="grid grid-cols-1 gap-4">
			<header class="flex items-center justify-between">
				<h2 id={titleId}>{mode === "edit" ? editTitle : m.profile_note()}</h2>
				<button type="button" class="close" aria-label={m.common_close()} onclick={() => dialog?.close()}>
					<fa fa-xmark aria-hidden="true"></fa>
				</button>
			</header>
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
				<form class="grid grid-cols-1 gap-4" inert={!!saveNote.pending} {...saveNote.enhance(async ({ element, submit }) => {
					if (!await submit() || !element.isConnected) return
					dialog?.close()
					if (note) animateNoteEntry(anchor)
				})}>
					<div class="composer">
						<textarea bind:this={input} {...saveNote.fields.text.as("text")} rows="3" maxlength="60"
							aria-label={m.profile_note()} placeholder={m.profile_note_placeholder()}></textarea>
						<div class="flex items-center justify-between pr-3">
							<button type="button" class="add-music" aria-label={m.profile_music_add()} aria-expanded={searching}
								{@attach tooltip} onclick={() => {
									stop()
									searching = !searching
								}}>
								<fa fa-music aria-hidden="true"></fa>
							</button>
							<output>{formatNumber(draft.length)} / {formatNumber(60)}</output>
						</div>
					</div>
					<input {...saveNote.fields.track.as("hidden", selected ? String(selected.id) : "")} />
					{#if searching || selected}
						<NoteMusic bind:song={selected} bind:searching {preview} {stop} />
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
			{:else if mode === "read" && note}
				{#if song}
					<div class="reader-song">
						<SongCover artwork={song.artwork} size={80} />
						<div class="reader-track">
							{@render preview(song)}
							<a href={song.url} target="_blank" rel="noreferrer" aria-label="{m.profile_music_apple()} · {songLabel(song)} - {song.artist}">
								<strong>{song.title}</strong>{#if song.explicit}&nbsp;<ExplicitBadge />{/if} - {song.artist}
							</a>
						</div>
						<MusicCredit />
					</div>
				{/if}
				{#if note.text}<p class="text-center"><q>{note.text}</q></p>{/if}
				{#if owner}
					<button type="button" class="btn btn-primary justify-self-end" onclick={edit}>{m.profile_note_edit()}</button>
				{/if}
			{/if}
			{#if failed}<span role="alert" class="text-red-500">{m.profile_music_unavailable()}</span>{/if}
		</div>
	</dialog>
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
		border-radius: 20px;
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
	.reader-song { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 12px; }
	.reader-track { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; font-size: 15px; line-height: 1.4; }
	.reader-track a { color: var(--muted); text-decoration: none; }
	.reader-track a:hover { text-decoration: underline; }
	.reader-track strong { font-size: inherit; color: var(--light-text); }
	.play { position: relative; display: grid; justify-self: center; flex: none; padding: 0; background: none; border: none; border-radius: 50%; color: white; cursor: pointer; }
	.play::after { content: ""; position: absolute; inset: -8px; }
	@media (prefers-reduced-motion: no-preference) {
		.play circle.active { transition: stroke-dashoffset 250ms linear; }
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
	dialog a { overflow-wrap: anywhere; }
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
	.compact .bubble { padding: 8px 10px; font-size: 14px; border-radius: 16px; }
	.compact .caption { line-clamp: 2; -webkit-line-clamp: 2; }
	.compact .bubble::before { left: calc(50% - 23px); }
	.compact .bubble::after { left: calc(50% - 29px); }
	dialog {
		width: min(416px, 100% - 32px);
		max-height: 90dvh;
		overflow-y: auto;
		padding: 18px 22px 22px;
		border-radius: 16px;
		background: var(--accent);
		box-shadow: 0 8px 32px #0006;
		border: 1px solid var(--accent2);
	}
	dialog::backdrop { background: #0009; }
	h2 { font-size: 22px; font-weight: 650; }
	.close, .delete { border: none; background: none; cursor: pointer; }
	.close { height: 39px; width: 39px; color: var(--muted); font-size: 19px; }
	strong { font-size: 15px; font-weight: 600; }
	.duration { color: var(--muted); font-size: 13px; }
	.composer {
		border: 1px solid var(--accent3);
		border-radius: 12px;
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
	.add-music { display: grid; place-items: center; width: 44px; height: 38px; border: none; background: none; color: var(--muted); cursor: pointer; border-radius: 10px; }
	.add-music:hover, .add-music[aria-expanded="true"] { color: var(--link); }
	output { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
	p { padding: 0; font-size: 1rem; font-weight: 400; overflow-wrap: anywhere; white-space: pre-wrap; line-height: 1.5; }
	.delete { color: #ff999d; font-size: 14px; min-height: 44px; }
	.btn { min-height: 44px; }
	@media (max-width: 1023px) {
		.anchor { max-width: 160px; bottom: calc(100% - 6px); left: 59%; }
		.bubble { font-size: 15px; padding: 9px 14px; line-height: 1.3; }
		.music { font-size: 14px; }
		.more { width: 44px; height: 44px; }
		.add-music { height: 44px; }
		.bubble::before { left: 13px; width: 12px; height: 12px; }
		.bubble::after { left: 6px; width: 6px; height: 6px; }
		dialog { padding: 14px 16px 20px; }
		.close { width: 44px; height: 44px; }
	}
</style>
