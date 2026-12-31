<script lang="ts">
	const { artwork, size = 40 }: { artwork?: string; size?: number } = $props()
</script>

<span class="cover" aria-hidden="true" style:width="{size}px" style:height="{size}px">
	<fa fa-music></fa>
	{#if artwork}
		<img src={artwork} alt="" width={size} height={size} loading="lazy" referrerpolicy="no-referrer"
			onerror={event => event.currentTarget.setAttribute("hidden", "")}
			onload={event => event.currentTarget.removeAttribute("hidden")} />
	{/if}
</span>

<style>
	.cover { position: relative; display: grid; place-items: center; border-radius: 10%; overflow: hidden; background: var(--accent2); color: var(--muted); }
	img { position: absolute; inset: 0; object-fit: cover; background: var(--accent2); }
</style>
