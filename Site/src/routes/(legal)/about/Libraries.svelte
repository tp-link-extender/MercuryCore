<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
</script>

<div class="relative lg:(transform translate-x--10vw)">
	<div class="transform translate-x-7vw">
		<img
			id="l2"
			class="absolute w-5/6 lg:w-full"
			src="/about_assets/library2.png"
			loading="lazy"
			alt={m.public_about_library_alt()} />
	</div>
	<div class="transform translate-y-15vh">
		<img
			id="l1"
			class="absolute w-5/6 lg:w-full"
			src="/about_assets/library1.png"
			loading="lazy"
			alt={m.public_about_library_alt()} />
	</div>
</div>

<style>
	@keyframes bob {
		0% {
			transform: translateY(0);
		}
		50% {
			transform: translateY(10px);
		}
		100% {
			transform: translateY(0);
		}
	}

	img {
		border-radius: var(--rounding-xl);
		border: 5px solid var(--darker);
		box-shadow: 4px 4px 15px #000;
		animation-timing-function: ease-in-out;
	}

	#l1 {
		animation: bob 4s infinite;
	}

	#l2 {
		animation: bob 5.1s infinite;
		animation-delay: 2.4s;
	}
</style>
