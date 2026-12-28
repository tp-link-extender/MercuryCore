<script lang="ts">
	import { onDestroy } from "svelte"
	import { type LauncherPlatform, launcherFiles } from "#lib/launcher.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { PlaceLauncher } from "../routes/(main)/place/[id]/[name]/launcher.svelte"

	const { data, place }: {
		data: { launcher: LauncherPlatform; orbiterURL: string; scheme: string; siteName: string; domain: string }
		place: { id: number; name: string; clientVersion: number | string }
	} = $props()
	const id = $props.id()
	const launcher = new PlaceLauncher({
		clientVersion: () => place.clientVersion,
		orbiterURL: () => data.orbiterURL,
		place: () => ({ id: String(place.id), privateTicket: "" }),
		scheme: () => data.scheme,
	})
	onDestroy(() => launcher.destroy())

	const download = $derived(launcherFiles[data.launcher === "other" ? "windows" : data.launcher])
	const message = $derived.by((): string => {
		const name = place.name
		switch (launcher.current) {
			case "fail": return m.place_launch_failed({ name })
			case "full": return m.place_full({ name })
			case "not installed": return m.place_launch_not_installed({ siteName: data.siteName })
			case "ready": return m.place_launch_ready({ name })
			case "starting": return m.place_launch_starting({ name })
			case "success": return m.place_launch_success({ name })
			case "waiting": return m.home_launch_waiting({ name })
		}
	})
</script>

<button onclick={launcher.joinPlace} class="btn btn-primary" popovertarget={id}>
	<fa class="fa-play" aria-hidden="true"></fa>
	{m.home_play()}
</button>

<div {id} bind:this={launcher.popover} popover="auto">
	<div class="flex flex-col items-center text-center gap-4 p-6">
		<img src="/assets/icon" width="96" height="96" alt={m.nav_logo_alt({ siteName: data.siteName })} />
		<span role="status">{message}</span>
		{#if launcher.current === "not installed"}
			<a class="btn btn-primary" href="https://setup.{data.domain}/{download}">
				{m.place_download_launcher()}
			</a>
		{/if}
	</div>
</div>

<style>
	button.btn {
		position: relative;
		display: inline-flex;
		gap: 8px;
		align-items: center;
		justify-content: center;
		height: var(--play-height, 44px);
		padding: 0 24px;
		font-size: var(--play-size, 15px);
		font-weight: 550;
		background: #702be1;
		border-radius: 7px;
	}
	button.btn:hover { background: #803def; }
	@media (max-width: 1023px) {
		button.btn { height: var(--play-height, 40px); font-size: var(--play-size, 14px); padding-inline: 15px; }
	}
</style>
