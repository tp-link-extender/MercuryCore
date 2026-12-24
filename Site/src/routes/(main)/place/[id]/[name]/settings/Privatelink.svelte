<script lang="ts">
	import { onDestroy } from "svelte"
	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { successOf } from "#lib/validate.ts"
	import { privatelinkForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	const privatelinkFormFor = $derived(privatelinkForm.for(data.id))

	let value = $derived(
		encodeURI(
			`https://${data.domain}/place/${data.id}/${data.slug}?privateServer=${data.privateTicket}`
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

<form {...privatelinkFormFor}>
	<fieldset class="flex flex-wrap pb-2">
		<label for="privateLink" class="w-full md:w-1/4">
			{m.place_private_link()}
		</label>
		<div class="w-full md:w-3/4">
			<div class="input-group">
				<input id="privateLink" {value} disabled />
				<button
					type="button"
					onclick={copyLink}
					class="btn btn-tertiary border-[--accent2] border-l-0"
					aria-label={m.place_copy_link()}>
					<fa fa-copy></fa>
				</button>
				<button
					class="btn btn-{successOf(privatelinkFormFor.result)
						? 'success'
						: 'secondary'}">
					<fa fa-rotate></fa>
					{#if privatelinkFormFor.pending > 0}
						{m.common_working()}
					{:else}
						{successOf(privatelinkFormFor.result) || m.place_regenerate()}
					{/if}
				</button>
			</div>
			{#if copyStatus === "copied"}
				<small
					id="copiedSuccess"
					transition:fade
					class="block text-yellow-500">
					{m.place_link_copied()}
				</small>
			{:else if copyStatus === "failed"}
				<small
					id="copiedFailed"
					transition:fade
					class="block text-red-500">
					{m.place_link_copy_failed()}
				</small>
			{/if}

			<small class="formhelp">
				{m.place_private_link_help()}
			</small>
		</div>
	</fieldset>
</form>
