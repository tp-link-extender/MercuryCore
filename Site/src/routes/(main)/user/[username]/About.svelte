<script lang="ts">
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { formatDate } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { saveAbout } from "./profile.remote.ts"

	let { owner, description, created, editing = $bindable(false) }: {
		owner: boolean
		editing: boolean
		description: string | null
		created: Date
	} = $props()

	function open(): void {
		saveAbout.fields.description.set(description ?? "")
		editing = true
	}
</script>

{#if owner && !editing}
	<button type="button" class="pen" aria-label={m.profile_edit_about()} {@attach tooltip} onclick={open}>
		<fa fa-pencil></fa>
	</button>
{/if}
{#if editing}
	<form {...saveAbout.enhance(async ({ submit }) => {
		if (await submit()) editing = false
	})} class="grid gap-2 pt-2">
		<textarea {...saveAbout.fields.description.as("text", description ?? "")} aria-label={m.profile_about()} maxlength="1000" rows="4"
			class="w-full p-3 rounded-2 bg-darker light-text"></textarea>
		<FormIssues formData={saveAbout} />
		<div class="flex gap-2">
			<button class="btn btn-primary" disabled={!!saveAbout.pending}>{m.profile_save()}</button>
			<button type="reset" class="btn btn-cancel btn-tertiary" disabled={!!saveAbout.pending} onclick={() => editing = false}>{m.profile_cancel()}</button>
		</div>
	</form>
{:else}
	<p class="whitespace-pre-wrap pt-2 pb-0">{description || m.profile_empty_about()}</p>
{/if}
<div class="joined flex gap-2 items-center pt-4">
	<fa fa-calendar></fa>{m.profile_joined()}
	<strong>{formatDate(created)}</strong>
</div>

<style>
	.pen { position: absolute; top: 0; right: 0; width: 32px; height: 32px; border: none; background: none; color: var(--muted); cursor: pointer; }
	.pen:hover { color: var(--link); }
	p { overflow-wrap: anywhere; }
	.joined { color: var(--muted); font-size: 14px; }
	strong { color: var(--light-text); }
</style>
