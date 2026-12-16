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
		<a
			class="btn btn-primary inline-flex mt-6"
			href="https://setup.{data.domain}/{data.siteName}PlayerLauncher.exe">
			<b>Download 2013</b>
			<fa fa-download class="pl-1"></fa>
		</a>
	</div>
</div>
