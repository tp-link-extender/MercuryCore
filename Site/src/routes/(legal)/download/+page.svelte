<script lang="ts">
	import Head from "#components/Head.svelte"
	import { launcherFiles } from "#lib/launcher.ts"

	const { data } = $props()

	const names = { linux: "Linux", windows: "Windows" }
	// Only the visitor's own platform's launcher, or both when it isn't one that has a launcher
	const shown = $derived<("linux" | "windows")[]>(
		data.platform === "other" ? ["windows", "linux"] : [data.platform]
	)
</script>

<Head name={data.siteName} title="Download" />

<h1 class="text-center">Download {data.siteName}</h1>

<div class="ctnr pt-12 max-w-200">
	<div class="light-text text-center">
		<h2 class="text-base">
			Download the {data.siteName} client to start playing.
		</h2>
		<div class="flex flex-wrap justify-center gap-4 mt-6">
			{#each shown as platform}
				<a
					class="btn btn-primary inline-flex"
					href="https://setup.{data.domain}/{launcherFiles[platform]}">
					<b>Download for {names[platform]}</b>
					<fa fa-arrow-down class="pl-1"></fa>
				</a>
			{/each}
		</div>
	</div>
</div>
