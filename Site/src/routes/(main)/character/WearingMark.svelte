<script lang="ts">
	import Hanger from "#components/Hanger.svelte"
</script>

<span class="marked">
	<Hanger />
</span>

<style>
	.marked {
		position: absolute;
		display: grid;
		place-items: center;
		top: 8px;
		right: 8px;
		border-radius: 50%;
		width: 25px;
		font-size: 14px;
		height: 25px;
		background: var(--character-purple);
		color: white;
	}
	@media (prefers-reduced-motion: no-preference) {
		.marked {
			animation: mark 160ms ease-out;
		}
		@keyframes mark {
			from {
				opacity: 0;
				transform: scale(0.85);
			}
		}
	}
</style>
