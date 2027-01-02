<script lang="ts">
	import Profile from "../../../user/[username]/+page.svelte"
	import type { PageProps } from "./$types"

	const props: PageProps = $props()
</script>

<Profile {...props} />
