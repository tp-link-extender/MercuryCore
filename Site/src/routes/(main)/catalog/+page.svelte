<script lang="ts">
	import AssetBrowse from "#components/AssetBrowse.svelte"
	import type { PageProps } from "./$types"

	const { data }: PageProps = $props()
</script>

<AssetBrowse {data} section="catalog" />
