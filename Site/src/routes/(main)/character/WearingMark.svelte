<span class="marked">
	<svg
		width="17"
		height="17"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.9"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path
			d="M9.6 6a2.4 2.4 0 1 1 3.6 2.1Q12 8.7 12 10v1L2.7 17.4Q1 19.5 4 19.5h16q3 0 .5-2L12 11"
		/>
	</svg>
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
