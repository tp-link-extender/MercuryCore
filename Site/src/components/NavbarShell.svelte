<script lang="ts">
	import type { Snippet } from "svelte"
	import { m } from "#lib/paraglide/messages.js"

	const {
		siteName,
		home = "/",
		icon = "/assets/icon",
		hidden = false,
		links,
		children
	}: {
		siteName: string
		home?: string
		icon?: string
		hidden?: boolean
		links?: [title: string, href: string, icon?: string][]
		children: Snippet
	} = $props()
</script>

<nav class="py-0 justify-start z-11" {hidden}>
	<div class="bg-a pt-1 px-2 sm:px-4 flex items-center w-full lg:pb-2px h-13.5">
		<a class="light-text text-xl no-underline <sm:hidden fw-500" href={home}>
			{siteName}
		</a>
		<a class="light-text text-xl no-underline sm:hidden" href={home}>
			<img src={icon} alt={m.nav_logo_alt({ siteName })} class="size-8" />
		</a>
		{#if links}
			<div class="nav-links <lg:hidden pl-6 pr-2 flex flex-row pl-3">
				{#each links as [title, href]}
					<a class="btn light-text border-0" {href}>{title}</a>
				{/each}
			</div>
		{/if}
		{@render children()}
	</div>
</nav>
