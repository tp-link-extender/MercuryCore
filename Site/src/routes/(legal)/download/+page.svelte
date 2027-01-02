<script lang="ts">
	import { Canvas, T } from "@threlte/core"
	import { GLTF, OrbitControls } from "@threlte/extras"
	import Head from "#components/Head.svelte"
	import { downloadOrder, launcherFiles } from "#lib/launcher.ts"
	import { m } from "#lib/paraglide/messages.js"
	import Horizon from "./Horizon.svelte"

	const { data } = $props()
	const names = Object.freeze({ android: "Android (ARM64)", ios: "iOS (ARM64)", linux: "Linux", windows: "Windows (x64)" })
	const [primary, ...alternates] = $derived(downloadOrder[data.platform])
</script>

<Head name={data.siteName} title={m.footer_download()} />

<div class="download light-text relative isolate flex items-center justify-center px-5">
	<Horizon />
	<h1 class="sr-only">{m.public_download_heading({ siteName: data.siteName })}</h1>
	<div class="actions grid w-full max-w-80 gap-3">
		<div class="relative h-32 sm:h-36 -translate-y-6" aria-hidden="true">
			<div class="absolute inset-x-0 -inset-y-1/4">
				<Canvas>
					<T.PerspectiveCamera makeDefault position={[100, 20, 100]}>
						<OrbitControls
							autoRotate
							autoRotateSpeed={7}
							rotateSpeed={0.1}
							enablePan={false}
							enableZoom={false} />
					</T.PerspectiveCamera>
					<T.DirectionalLight color="white" position={[15, 45, 20]} intensity={3} />
					<T.HemisphereLight skyColor="white" groundColor="#7531ff" intensity={2} />
					<GLTF url="/landing/mercury2.glb" />
				</Canvas>
			</div>
		</div>
		<a
			class="btn btn-secondary py-4 text-center text-lg"
			href="https://setup.{data.domain}/{launcherFiles[primary]}">
			<b>{m.download_for_platform({ platform: names[primary] })}</b>
		</a>
		<div class="alternate flex flex-col items-center text-sm sm:flex-row sm:justify-center sm:gap-x-2">
			{#each alternates as platform, index (platform)}
				{#if index > 0}<span class="<sm:hidden" aria-hidden="true">·</span>{/if}
				<a
					class="alternate whitespace-nowrap py-2 no-underline hover:underline"
					aria-label={m.download_for_platform({ platform: names[platform] })}
					href="https://setup.{data.domain}/{launcherFiles[platform]}">
					{names[platform]}
				</a>
			{/each}
		</div>
	</div>
</div>

<style>
	.download {
		container-type: size;
		min-height: 30rem;
		padding-bottom: 6svh;
	}

	.alternate {
		color: hsl(var(--hue) 75% 82%);
	}

	a.alternate:hover {
		color: white;
	}

	.download:has(.actions a:is(:hover, :focus-visible)) {
		--highlight: 1;
	}
</style>
