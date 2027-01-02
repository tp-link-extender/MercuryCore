<script lang="ts">
	import { Canvas, T } from "@threlte/core"
	import { GLTF, OrbitControls } from "@threlte/extras"
	import { onMount } from "svelte"
	import Head from "#components/Head.svelte"
	import LocaleSwitcher from "#components/LocaleSwitcher.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { initGradient } from "#lib/vendor/stripe-gradient/gradient.ts"
	import Waves from "./Waves.svelte"
	import "../../styles/landing-palette.css"

	const items: { name: string; camPos: [number, number, number] }[] = [
		{ camPos: [100, 20, 100], name: "mercury" },
		{ camPos: [100, 20, 100], name: "mercury2" },
		{ camPos: [100, 60, 100], name: "moon" },
		{ camPos: [100, 100, 100], name: "rock" }
	]
	const item = items[Math.floor(Math.random() * items.length)]

	// Gradient must run upon page being loaded, and cannot be rendered on serverside.
	let gradientCanvas = $state<HTMLCanvasElement>()
	let canvasOpacity = $state(0)
	let infoPadding = $state(50)
	let infoTextMargin = $state(-30)

	onMount(() => {
		const stopGradient = gradientCanvas && initGradient(gradientCanvas)
		// fade gradient and moon in
		canvasOpacity = 1
		infoPadding = 30
		infoTextMargin = 0
		return stopGradient
	})

	const { data } = $props()

	let description = $derived(`${data.siteName}${data.longTagline ? `: ${data.longTagline}` : ""}`)
</script>

<Head
	name={data.siteName}
	title={description}
	{description}
	ogImage="/mercury.gif" />

<div class="fixed top-4 end-4 z-10">
	<LocaleSwitcher class="bg-transparent light-text border-0" />
</div>

<div id="gradientbg" class="w-full h-full fixed"></div>

<canvas
	bind:this={gradientCanvas}
	class="landing-palette w-full h-full fixed"
	style="opacity: {canvasOpacity}">
</canvas>

<Waves reverse />

<div
	id="info"
	class="ctnr flex justify-center items-center h-75vh"
	style="padding-top: {infoPadding}vh">
	<div
		id="moon"
		class="absolute w-full h-20vh"
		style="opacity: {canvasOpacity}">
		<!-- The model is only decoration, so the page carries on without it if WebGL fails -->
		<svelte:boundary onerror={e => console.warn(e)}>
			<Canvas>
				<T.PerspectiveCamera makeDefault position={item.camPos}>
					<OrbitControls
						autoRotate
						autoRotateSpeed={Math.random() > 0.5 ? 10 : -10}
						rotateSpeed={0.1}
						enablePan={false}
						panSpeed={0.1}
						enableZoom={false} />
				</T.PerspectiveCamera>
				<T.DirectionalLight color="white" position={[15, 45, 20]} intensity={3} />
				<T.HemisphereLight skyColor="white" groundColor="#7531ff" intensity={2} />
				<GLTF url="/landing/{item.name}.glb" />
			</Canvas>
			{#snippet failed()}{/snippet}
		</svelte:boundary>
	</div>
	<div
		id="infotext"
		class="flex flex-col justify-center items-center relative"
		style="padding-top: {infoTextMargin}vh">
		<h1 class="font-bold opacity-75 text-16">{data.siteName}</h1>
		{#if data.longTagline}
			<p class="lead text-center">{data.longTagline}</p>
		{/if}
		<div class="inline pb-2">
			<a
				type="button"
				href="/login"
				class="inline btn btn-sm btn-secondary">
				<b>{m.nav_login()}</b>
				<fa fa-right-to-bracket class="pl-1"></fa>
			</a>
			<a
				type="button"
				href="/register"
				class="inline btn btn-sm btn-primary">
				<b>{m.nav_register()}</b>
				<fa fa-plus class="pl-1"></fa>
			</a>
		</div>
		<a href="/about" class="btn btn-sm btn-tertiary">
			{m.landing_about()}
			<fa fa-circle-question class="pl-1"></fa>
		</a>
	</div>
</div>

<style>
	canvas,
	#moon {
		transition: opacity 0.75s ease-in;
	}

	#gradientbg {
		background: linear-gradient(
			25deg,
			var(--gradient-color-2),
			var(--gradient-color-4),
			var(--gradient-color-1),
			var(--gradient-color-3)
		);
	}

	#info,
	#infotext {
		transition: padding-top 1s ease-in-out;
	}

	#moon {
		margin-bottom: 22rem;
	}
</style>
