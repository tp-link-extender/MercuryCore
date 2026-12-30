<script lang="ts">
	import FormIssues from "#components/forms/FormIssues.svelte"
	import Input from "#components/forms/Input.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { successOf } from "#lib/validate.ts"
	import type { PageData } from "./$types"
	import { purgeForm } from "./settings.remote"

	const { data }: { data: PageData } = $props()
	const purge = $derived(purgeForm.for(data.id))
	const confirmed = $derived(!!data.name.trim() && purge.fields.confirmation.value() === data.name)
	let dialog: HTMLDialogElement
	let success = $state<string>()

	function open(): void {
		success = undefined
		purge.element?.reset()
		purge.fields.confirmation.set("")
		dialog.showModal()
	}
</script>

<section>
	<div>
		<h2>{m.place_saved_data()}</h2>
		<p>{m.place_saved_data_help()}</p>
	</div>
	<button type="button" class="btn btn-red-secondary" aria-haspopup="dialog" onclick={open} disabled={!!purge.pending}>
		<fa fa-trash aria-hidden="true"></fa>{m.place_purge()}
	</button>
	{#if success}<p role="status">{success}</p>{/if}
</section>

<dialog bind:this={dialog} class="light-text" aria-labelledby="purge-title" oncancel={event => {
	if (purge.pending) event.preventDefault()
}}>
	<form class="settings-form" {...purge.enhance(async ({ submit }) => {
		if (!confirmed || purge.pending > 1) return
		if (await submit()) {
			success = successOf(purge.result)
			dialog.close()
		}
	})}>
		<h2 id="purge-title">{m.place_purge_title()}</h2>
		<p>{m.place_purge_message({ game: data.name })}</p>
		<p class="warning">{m.place_purge_warning()}</p>
		<input {...purge.fields.id.as("hidden", data.id)} />
		<Input formData={purge} name="confirmation" label={m.place_purge_confirm({ game: data.name })}
			autocomplete="off" spellcheck={false} required disabled={!!purge.pending} />
		<FormIssues formData={purge} />
		<footer>
			<button type="button" class="btn btn-cancel btn-tertiary" disabled={!!purge.pending} onclick={() => dialog.close()}>{m.profile_cancel()}</button>
			<button class="btn btn-danger" disabled={!confirmed || !!purge.pending}>{m.place_purge()}</button>
		</footer>
	</form>
</dialog>

<style>
	section { display: flex; align-items: center; flex-wrap: wrap; gap: 16px 24px; padding-block: 24px; border-top: 1px solid var(--accent2); }
	section div { flex: 1 1 355px; display: grid; gap: 7px; }
	h2 { font-size: 21px; line-height: 1.3; font-weight: 680; letter-spacing: -.025em; }
	p { color: var(--muted); padding: 0; }
	p[role="status"] { flex-basis: 100%; color: var(--link); }
	.btn-red-secondary { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 16px; border-radius: 8px; font-size: 14px; font-weight: 600; color: #ff9eaa; background: #361a22; border-color: #92424e; }
	.btn-red-secondary:hover { background: #54252e; }
	dialog { width: min(444px, 94vw); padding: 22px; border-radius: 15px; background: var(--accent1); border: 1px solid var(--accent2); }
	dialog::backdrop { background: #050409b8; }
	form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; overflow-wrap: anywhere; }
	.warning { color: #ffb5bc; font-size: 14px; }
	footer { flex-wrap: wrap; }
	@media (max-width: 550px) {
		.btn-red-secondary { width: 100%; }
		section h2 { font-size: 18px; }
	}
</style>
