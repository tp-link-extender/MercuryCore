<script lang="ts">
	
	import fade from "#lib/fade.ts"
import { m } from "#lib/paraglide/messages.js"

	const {
		privateTicket,
		thumbnails,
		id,
		slug
	}: {
		privateTicket: string
		thumbnails: number[]
		id: number | string
		slug: string
	} = $props()

	const query = $derived(privateTicket ? `?privateServer=${encodeURIComponent(privateTicket)}` : "")

	function scroll(e: MouseEvent) {
		const url = new URL((e.target as HTMLAnchorElement)?.href).hash.slice(1)
		document.querySelector(`#${url}`)?.scrollIntoView(false) // (false) prevents page scrolling to top of element
	}
</script>

<div
	in:fade
	class="carousel inline-flex overflow-hidden scroll-smooth rounded-4">
	{#each thumbnails as _, i}
		{const thumbs = $derived(thumbnails.length)}
		<div
			id="slide{i + 1}"
			class={[
				"carousel-item box-content flex-none relative w-full",
				{ active: !i }
			]}>
			<img
				src="/place/{id}/{slug}/thumbnail/{thumbnails[i]}{query}"
				loading={i ? "lazy" : "eager"}
				class="w-full"
				alt={m.place_thumbnail_alt()} />
			{#if thumbs > 1}
				<div
					class="absolute flex justify-between top-1/2 -translate-y-1/2 left-4 right-4">
					<a
						href="#slide{i < 1 ? thumbs : i}"
						class="carousel-button"
						onclick={e => {
							e.preventDefault()
							scroll(e)
						}}>
						❮
					</a>
					<a
						href="#slide{i === thumbs - 1 ? 1 : i + 2}"
						class="carousel-button"
						onclick={e => {
							e.preventDefault()
							scroll(e)
						}}>
						❯
					</a>
				</div>
			{/if}
		</div>
	{/each}
</div>

<style lang="postcss">
	.carousel {
		scroll-snap-type: x mandatory;
	}
	.carousel-item {
		scroll-snap-align: start;
	}

	.carousel-button {
		@apply flex items-center justify-center text-white no-underline size-10 rounded-full;
		background: var(--background);
		border: 1px solid var(--accent3);
	}
</style>
