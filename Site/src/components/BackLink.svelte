<script lang="ts">
	const {
		href,
		label
	}: {
		href: string
		label: string
	} = $props()
</script>

<a class="back-link" {href}><fa fa-chevron-left aria-hidden="true"></fa>{label}</a>

<style>
	.back-link {
		display: inline-flex;
		gap: 7px;
		align-items: center;
		align-self: flex-start;
		font-size: 14px;
		font-weight: 560;
		color: #c6abff;
		text-decoration: none;
	}
	.back-link:hover {
		text-decoration: underline;
	}
</style>
