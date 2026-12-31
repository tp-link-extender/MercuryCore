<script lang="ts">
	import Emphasised from "#components/Emphasised.svelte"

	const { icon, count, one, many }: {
		icon: string
		count: number
		one(inputs: { count: number }): string
		many(inputs: { count: number }): string
	} = $props()
</script>

<div>
	<fa class={icon}></fa>
	<Emphasised message={count === 1 ? one({ count }) : many({ count })} />
</div>
