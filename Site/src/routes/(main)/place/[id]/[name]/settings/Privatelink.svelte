<script lang="ts">
	import { onDestroy } from "svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { successOf } from "#lib/validate.ts"
	import { privatelinkForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const privatelinkFormFor = $derived(privatelinkForm.for(data.id))

	let value = $derived(
		encodeURI(
			`${new URL(data.url).origin}/place/${data.id}/${data.slug}?privateServer=${data.privateTicket}`
		)
	)

	// Used where the Clipboard API is missing (insecure origins) or refuses
	const copyWithSelection = (text: string): boolean => {
		const field = document.createElement("textarea")
		field.value = text
		field.setAttribute("readonly", "")
		field.style.position = "fixed"
		field.style.opacity = "0"
		document.body.append(field)
		field.select()
		const copied = document.execCommand("copy")
		field.remove()
		return copied
	}

	const copyText = async (text: string): Promise<boolean> => {
		try {
			await navigator.clipboard.writeText(text)
			return true
		} catch {
			return copyWithSelection(text)
		}
	}

	let copyStatus = $state<"idle" | "copied" | "failed">("idle")
	let copyTimer: ReturnType<typeof setTimeout> | undefined

	onDestroy(() => clearTimeout(copyTimer))

	const copyLink = async () => {
		copyStatus = (await copyText(value)) ? "copied" : "failed"
		clearTimeout(copyTimer)
		copyTimer = setTimeout(() => (copyStatus = "idle"), 4000)
	}
</script>

<div class="fieldline">
	<div class="line">
		<label for="privateLink">{m.place_private_link()}</label>
		<button form="new-link" type="submit" class="subaction" disabled={!!privatelinkFormFor.pending}>
			<fa fa-rotate aria-hidden="true"></fa>
			{privatelinkFormFor.pending ? m.common_working() : m.place_regenerate()}
		</button>
	</div>
	<div class="flex gap-2">
		<input id="privateLink" class="link-field" {value} readonly />
		<button type="button" onclick={copyLink} class="btn btn-tertiary copy-link whitespace-nowrap">{m.place_copy_link()}</button>
	</div>
	<p class="help">{m.place_private_link_help()}</p>
	<FormIssues formData={privatelinkFormFor} />
	{#if copyStatus !== "idle" || successOf(privatelinkFormFor.result)}
		<small role="status">{copyStatus === "copied" ? m.place_link_copied() : copyStatus === "failed" ? m.place_link_copy_failed() : successOf(privatelinkFormFor.result)}</small>
	{/if}
</div>
