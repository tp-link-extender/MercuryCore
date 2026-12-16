<script lang="ts">
	import Head from "#components/Head.svelte"

	const { data } = $props()
</script>

<Head name={data.siteName} title="Download" />

<h1 class="text-center">Download {data.siteName}</h1>

<div class="ctnr pt-12 max-w-200">
	<div class="light-text text-center">
		<h2 class="text-base">
			Download the {data.siteName} client to start playing.
		</h2>
		<div class="flex flex-wrap justify-center gap-4 mt-6">
			<a
				class="btn btn-primary inline-flex"
				href="https://setup.{data.domain}/MercuryLauncher_win-x64.exe">
				<b>Download for Windows</b>
				<fa fa-arrow-down class="pl-1"></fa>
			</a>
			<a
				class="btn btn-primary inline-flex"
				href="https://setup.{data.domain}/MercuryLauncher_linux-x64">
				<b>Download for Linux</b>
				<fa fa-arrow-down class="pl-1"></fa>
			</a>
		</div>
	</div>
</div>
