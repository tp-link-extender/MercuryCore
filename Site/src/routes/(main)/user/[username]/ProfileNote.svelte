<script lang="ts">
	import FormIssues from "#components/forms/FormIssues.svelte"
	import User from "#components/User.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"
	import { saveNote } from "./profile.remote.ts"

	const { data, owner }: { data: PageData; owner: boolean } = $props()
	let dialog: HTMLDialogElement | undefined = $state()
	let input: HTMLTextAreaElement | undefined = $state()
	let now = $state(Date.now())
	const remaining = $derived((data.note?.expires.getTime() ?? 0) - now)
	const note = $derived(remaining > 0 ? data.note : null)
	const minutes = $derived(Math.ceil(remaining / 60_000))
	const title = $derived(owner ? note ? m.profile_note_edit() : m.profile_note_add() : m.profile_note())
	const draft = $derived(saveNote.fields.text.value() ?? "")

	$effect(() => {
		if (!note) return
		const timer = setTimeout(() => {
			now = Date.now()
		}, Math.min(remaining, 60_000))
		return () => clearTimeout(timer)
	})

	function open(): void {
		now = Date.now()
		if (owner) saveNote.fields.text.set(note?.text ?? "")
		else if (!note) return
		dialog?.showModal()
		if (owner) input?.focus()
	}
</script>

{#if owner || note}
	<button type="button" class="bubble" data-profile-note aria-haspopup="dialog" onclick={open}
		aria-label={note ? `${owner ? title : m.profile_note_read()} · ${note.text}` : title}>
		<span>{note?.text ?? `+ ${title}`}</span>
	</button>

	<dialog bind:this={dialog} closedby="any" aria-labelledby="note-title" class="light-text">
		<div class="grid gap-4">
			<header class="flex items-center justify-between">
				<h2 id="note-title">{title}</h2>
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
			{#if owner}
				<form class="grid gap-4" {...saveNote.enhance(async ({ submit }) => {
					if (await submit()) dialog?.close()
				})}>
					<div class="relative">
						<textarea bind:this={input} {...saveNote.fields.text.as("text")} rows="3" maxlength="60"
							aria-label={m.profile_note()} placeholder={m.profile_note_placeholder()}></textarea>
						<output>{formatNumber(draft.length)} / {formatNumber(60)}</output>
					</div>
					<FormIssues formData={saveNote} />
					<div class="flex items-center justify-end gap-2 pt-1">
						{#if note}
							<button {...saveNote.fields.remove.as("submit", "yes")} class="delete" disabled={!!saveNote.pending}>{m.profile_note_delete()}</button>
							<div class="grow"></div>
						{/if}
						<button type="submit" class="btn btn-primary" disabled={!!saveNote.pending || !draft.trim() || draft.length > 60 || draft.trim() === note?.text}>
							{m.profile_note_share()}
						</button>
					</div>
				</form>
			{:else if note}
				<p>{note.text}</p>
			{/if}
		</div>
	</dialog>
{/if}

<style>
	.bubble {
		--bubble: #35353b;
		position: absolute;
		z-index: 3;
		bottom: calc(100% - 12px);
		left: 65%;
		width: max-content;
		max-width: 172px;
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
	.bubble span {
		display: -webkit-box;
		line-clamp: 3;
		-webkit-line-clamp: 3;
		-webkit-box-orient: vertical;
		overflow: hidden;
		overflow-wrap: anywhere;
		text-wrap: balance;
	}
	.bubble::before, .bubble::after {
		content: "";
		position: absolute;
		background: var(--bubble);
		border-radius: 50%;
		box-shadow: 0 2px 3px #0002;
	}
	.bubble::before { width: 14px; height: 14px; bottom: -7px; left: 17px; }
	.bubble::after { width: 7px; height: 7px; bottom: -16px; left: 10px; }
	dialog {
		width: min(416px, 100% - 32px);
		max-height: 90dvh;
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
	textarea {
		resize: none;
		display: block;
		width: 100%;
		padding: 14px 14px 26px;
		border: 1px solid var(--accent3);
		border-radius: 12px;
		background: var(--background);
		color: var(--light-text);
		font-size: 17px;
		font-weight: 450;
		line-height: 1.45;
	}
	output { position: absolute; right: 12px; bottom: 8px; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
	p { font-size: 19px; overflow-wrap: anywhere; white-space: pre-wrap; line-height: 1.45; }
	.delete { color: #ff999d; font-size: 14px; min-height: 44px; }
	.btn { min-height: 44px; }
	@media (max-width: 1023px) {
		.bubble { max-width: 160px; bottom: calc(100% - 6px); left: 59%; font-size: 15px; padding: 9px 14px; line-height: 1.3; }
		.bubble::before { left: 13px; width: 12px; height: 12px; }
		.bubble::after { left: 6px; width: 6px; height: 6px; }
		dialog { padding: 14px 16px 20px; }
		.close { width: 44px; height: 44px; }
	}
</style>
