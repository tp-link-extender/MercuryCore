<script lang="ts">
	import { onDestroy } from "svelte"
	import fade from "#lib/fade.ts"
	import { compatibleDevice, type LauncherPlatform, launcherFiles, quickPlayPath } from "#lib/launcher.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { goto } from "$app/navigation"
	import { PlaceLauncher } from "../routes/(main)/place/[id]/[name]/launcher.svelte"

	const { data, place, owner, gamePage = false, variant = "primary" }: {
		data: { launcher: LauncherPlatform; mobileDevice: boolean; orbiterURL: string; scheme: string; siteName: string; domain: string }
		place: { id: number | string; name: string; clientVersion: number | string; mobileEnabled: boolean; privateTicket?: string }
		owner?: string | Promise<string | undefined>
		gamePage?: boolean
		variant?: "primary" | "success"
	} = $props()
	const id = $props.id()
	const compatible = $derived(compatibleDevice(place, data.mobileDevice))
	const launcher = new PlaceLauncher({
		clientVersion: () => place.clientVersion,
		orbiterURL: () => data.orbiterURL,
		place: () => ({ id: String(place.id), privateTicket: place.privateTicket ?? "" }),
		scheme: () => data.scheme,
	})
	onDestroy(() => launcher.destroy())

	export function joinPlace(): void {
		if (!compatible) return
		launcher.popover?.showPopover()
		launcher.joinPlace()
	}

	function play(event: MouseEvent): void {
		const path = gamePage ? undefined : quickPlayPath(navigator.userAgent, place)
		if (!path) {
			launcher.joinPlace()
			return
		}
		event.preventDefault()
		goto(path, { state: { joinPlaceId: String(place.id) } })
	}

	const download = $derived(launcherFiles[data.launcher === "other" ? "windows" : data.launcher])
	const message = $derived.by((): string => {
		const { name } = place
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

<button type="button" disabled={!compatible} onclick={play} class={["btn", variant === "success" ? "btn-success" : "btn-primary", gamePage ? "launch" : "quick"]} popovertarget={id} popovertargetaction="show">
	{#if compatible}
		<fa class="fa-play" aria-hidden="true"></fa>
		{m.home_play()}
	{:else}
		{m.place_not_compatible()}
	{/if}
</button>

<div {id} bind:this={launcher.popover} popover="auto">
	<div class="flex flex-col px-6 pt-6 text-center">
		<img
			in:fade={{ duration: 500 }}
			src="/assets/icon"
			alt={m.nav_logo_alt({ siteName: data.siteName })}
			class="self-center size-32"
			width="128"
			height="128" />
		<span class="text-xl pt-6" role="status">
			{#if launcher.current === "waiting"}
				<svelte:boundary>
					{const username = $derived(await owner)}
					{username ? m.place_launch_waiting({ name: place.name, owner: username }) : message}

					{#snippet pending()}
						{message}
					{/snippet}
					{#snippet failed()}
						{message}
					{/snippet}
				</svelte:boundary>
			{:else}
				{message}
			{/if}
		</span>
		{#if launcher.current === "not installed"}
			<a class="btn btn-primary" href="https://setup.{data.domain}/{download}">
				<fa fa-download class="pr-2"></fa>
				{m.place_download_launcher()}
			</a>
		{/if}
	</div>
</div>

<style>
	button.launch {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 9px;
		min-height: 46px;
		padding: 0 12px;
		border-radius: var(--rounding);
		font-size: 17px;
		font-weight: 650;
	}
	@media (max-width: 630px) {
		button.launch { flex: 1; font-size: 16px; }
	}
	button.quick {
		position: relative;
		display: inline-flex;
		gap: 8px;
		align-items: center;
		justify-content: center;
		height: var(--play-height, 44px);
		padding: 0 24px;
		font-size: var(--play-size, 15px);
		font-weight: 550;
		border-radius: var(--rounding);
	}
	button.quick.btn-primary:enabled { background: #702be1; }
	button.quick.btn-primary:hover:enabled { background: #803def; }
	button:disabled {
		background: #39383e;
		border-color: #39383e;
		color: #d3d1d9;
		opacity: 1;
		cursor: not-allowed;
	}
	@media (max-width: 1023px) {
		button.quick { height: var(--play-height, 40px); font-size: var(--play-size, 14px); padding-inline: 15px; }
	}
</style>
