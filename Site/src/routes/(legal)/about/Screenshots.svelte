<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
</script>

<div class="relative">
	<div>
		<img
			id="s1"
			class="absolute w-5/6 lg:w-full"
			src="/about_assets/screenshot1.png"
			loading="lazy"
			alt={m.public_about_games_alt()} />
	</div>
	<div class="transform translate-x-7vw translate-y-16vh">
		<img
			id="s2"
			class="absolute w-5/6 lg:w-full"
			src="/about_assets/screenshot2.png"
			loading="lazy"
			alt={m.public_about_catalog_alt()} />
	</div>
	<div class="transform translate-x-14vw translate-y--16vh">
		<img
			id="s3"
			class="absolute w-5/6 lg:w-full"
			src="/about_assets/screenshot3.png"
			loading="lazy"
			alt={m.public_about_profile_alt()} />
	</div>
</div>

<style>
	@keyframes bob {
		0% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(-20px);
		}
		100% {
			transform: translateY(0);
		}
	}

	img {
		border-radius: var(--rounding-xl);
		border: 5px solid var(--darker);
		box-shadow: -4px 4px 15px #000;
		animation-timing-function: ease-in-out;
	}

	#s1 {
		animation: bob 6s infinite;
	}

	#s2 {
		animation: bob 7.1s infinite;
		animation-delay: 2.4s;
	}

	#s3 {
		animation: bob 6.6s infinite;
		animation-delay: 1.8s;
	}
</style>
