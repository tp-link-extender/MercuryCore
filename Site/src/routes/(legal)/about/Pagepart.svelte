<script lang="ts">
	// Used to allow a part of the page to be displayed fullscreen or on either side, and to be animated in.

	import type { Snippet } from "svelte"
	import type { Attachment } from "svelte/attachments"
	import { fly } from "svelte/transition"

	const {
		fullheight = false,
		children,
		...rest
	}: {
		fullheight?: boolean
		children: Snippet
		class?: string
	} = $props()

	let isInView = $state(true)

	// Hides the part once it is found to be off-screen, then flies it in the first time it is scrolled to
	const flyInOnce: Attachment = node => {
		const observer = new IntersectionObserver(
			([entry]) => {
				isInView = entry.isIntersecting
				if (isInView) observer.disconnect()
			},
			{ rootMargin: "-20%" }
		)
		observer.observe(node)
		return () => observer.disconnect()
	}
</script>

<div
	class="flex flex-row justify-center min-w-screen {rest.class || ''}"
	{@attach flyInOnce}>
	{#if isInView}
		<div
			in:fly={{ y: -100, duration: 500 }}
			class="flex flex-row items-center {fullheight
				? 'min-h-screen'
				: 'py-16'}">
			<div>
				{@render children()}
			</div>
		</div>
	{:else}
		<div class="min-h-screen"></div>
	{/if}
</div>
