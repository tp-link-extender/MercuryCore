<script lang="ts">
	import fade from "#lib/fade.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"

	const {
		group,
		num,
		total
	}: {
		group: {
			id: string
			name: string
			memberCount: number
		}
		num: number
		total: number
	} = $props()
</script>

<a
	in:fade={{ num, total }}
	{@attach tooltip} data-tooltip={group.name}
	class="card text-center light-text bg-darker no-underline rounded-4"
	href="/groups/{group.id}">
	<span class="line-clamp-4 break-words">{group.name}</span>
	<span class="self-end">
		<fa fa-user class="opacity-75"></fa>
		{formatNumber(group.memberCount)}
	</span>
</a>

<style>
	.card {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: var(--group-padding, 1rem);
		width: var(--group-size, 11rem);
		aspect-ratio: 1;
		border: none;
		transition: all 0.2s;
	}
</style>
