<script lang="ts">
	import { Canvas, T } from "@threlte/core"
	import { GLTF, OrbitControls } from "@threlte/extras"
	import Head from "#components/Head.svelte"
	import { launcherFiles } from "#lib/launcher.ts"
	import Horizon from "./Horizon.svelte"

	const { data } = $props()
	const names = Object.freeze({ linux: "Linux", windows: "Windows (x64)" })
	const primary = $derived(data.platform === "linux" ? "linux" : "windows")
	const alternate = $derived(primary === "linux" ? "windows" : "linux")
</script>

<Head name={data.siteName} title="Download" />

<div class="download light-text relative isolate flex items-center justify-center px-5">
	<Horizon />
	<h1 class="sr-only">Download the {data.siteName} client</h1>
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
			<b>Download for {names[primary]}</b>
		</a>
		<a
			class={data.platform === "other"
				? "btn btn-secondary py-4 text-center text-lg font-bold"
				: "alternate justify-self-center py-2 text-sm no-underline hover:underline"}
			href="https://setup.{data.domain}/{launcherFiles[alternate]}">
			Download for {names[alternate]}
		</a>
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
