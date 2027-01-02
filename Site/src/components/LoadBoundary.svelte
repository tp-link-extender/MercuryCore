<script lang="ts">
	import { type Snippet, untrack } from "svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { children, resetKey, onretry }: {
		children: Snippet
		/** A failed section is tried again when this changes. */
		resetKey: string
		/** Runs before a manual retry, to discard the failed result. */
		onretry: () => unknown
	} = $props()

	// Only set while the section has failed
	let reset: (() => void) | undefined

	function recover(): void {
		reset?.()
		reset = undefined
	}

	$effect(() => {
		void resetKey
		untrack(recover)
	})

	async function retry(): Promise<void> {
		// If it fails again, the recreated section shows the error again
		await Promise.resolve(onretry()).catch(() => {})
		recover()
	}
</script>

<svelte:boundary onerror={(_, r) => reset = r}>
	{@render children()}

	{#snippet failed()}
		<div class="flex flex-col items-center gap-3 pt-12 text-center" role="alert">
			<p>{m.common_load_error()}</p>
			<button type="button" class="btn btn-secondary" onclick={retry}>{m.common_try_again()}</button>
		</div>
	{/snippet}
</svelte:boundary>
