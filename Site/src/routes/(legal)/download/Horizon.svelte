<div class="sky absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
	<div class="atmosphere"></div>
	<div class="planet"></div>
</div>

<style>
	.sky {
		--scale: 0.55;
		--horizon: 28cqh;
		--radius: calc(78cqh * var(--scale));
		--horizontal-radius: max(52cqw, var(--radius));
		--curve: ellipse var(--horizontal-radius) var(--radius) at 50% calc(100% + var(--radius) - var(--horizon) * var(--scale));
		--fade: radial-gradient(ellipse var(--horizontal-radius) 50cqh at 50% 100%, black 18%, #000b 49%, #0003 78%, transparent);
		z-index: -1;
		background: black;
	}

	.sky::after {
		content: "";
		position: absolute;
		inset: auto 0 0;
		height: 39cqh;
		background:
			repeating-radial-gradient(circle at 43% 61%, black 0 0.65px, white 0.65px 1.3px) 0 0 / 79px 89px,
			repeating-radial-gradient(circle at 17% 83%, black 0 0.8px, white 0.8px 1.6px) 0 0 / 127px 131px,
			repeating-radial-gradient(circle at 72% 29%, black 0 0.9px, white 0.9px 1.8px) 0 0 / 113px 107px;
		background-blend-mode: difference;
		mix-blend-mode: overlay;
		opacity: 0.04;
	}

	.atmosphere {
		position: absolute;
		inset: 0;
		opacity: 0.95;
		mask-image: var(--fade), radial-gradient(var(--curve), transparent 96%, black 100%, #000b 106%, #0005 116%, #0001 134%, transparent 152%);
		mask-composite: intersect;
	}

	.atmosphere::before,
	.atmosphere::after {
		content: "";
		position: absolute;
		inset: auto 0 0;
		height: 39cqh;
	}

	.atmosphere::before {
		inset-inline: -12%;
		background:
			radial-gradient(ellipse 11% 48% at 50% 66%, hsl(var(--hue) 90% 85%), transparent),
			linear-gradient(
				90deg,
				hsl(var(--hue) 68% 25%) 24%,
				hsl(var(--hue) 72% 54%) 39%,
				hsl(var(--hue) 88% 75%) 50%,
				hsl(var(--hue) 76% 62%) 61%,
				hsl(var(--hue) 66% 31%) 76%
			);
	}

	.atmosphere::after {
		background: radial-gradient(
			ellipse 19% 70% at 50% 65%,
			hsl(var(--hue) 90% 87%),
			hsl(var(--hue) 85% 73% / 50%) 45%,
			transparent
		);
		opacity: var(--highlight, 0);
	}

	.planet {
		position: absolute;
		inset: 0;
		mask-image: var(--fade);
		filter: brightness(0.65);
		background:
			radial-gradient(
				var(--curve),
				black 65%,
				hsl(var(--hue) 69% 6%) 80%,
				hsl(var(--hue) 68% 14%) 90%,
				hsl(var(--hue) 65% 32%) 96%,
				hsl(var(--hue) 78% 65%) 98.5%,
				hsl(var(--hue) 86% 81%) 99.7%,
				hsl(var(--hue) 90% 89%) 100%,
				hsl(var(--hue) 88% 82% / 60%) 100.5%,
				hsl(var(--hue) 85% 72% / 33%) 103%,
				transparent 115%
			);
	}

	.planet::after {
		content: "";
		position: absolute;
		inset: 0;
		background:
			linear-gradient(
				100deg,
				hsl(var(--hue) 70% 12%) 34%,
				hsl(var(--hue) 76% 56%) 42%,
				transparent 49%,
				hsl(var(--hue) 83% 69%) 58%,
				hsl(var(--hue) 72% 17%) 66%
			);
		mask-image: radial-gradient(var(--curve), transparent 80%, black 100%, transparent 119%);
		mix-blend-mode: color;
	}

	@media (prefers-reduced-motion: no-preference) {
		.atmosphere::after {
			transition: opacity 600ms ease-out;
		}

		.atmosphere::before {
			animation: drift 11s ease-in-out -5.5s infinite alternate;
		}
	}

	@keyframes drift {
		from {
			transform: translateX(-9%);
		}
		to {
			transform: translateX(9%);
		}
	}
</style>
