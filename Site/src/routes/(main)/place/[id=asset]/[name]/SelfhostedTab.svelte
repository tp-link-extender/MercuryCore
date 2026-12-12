<script lang="ts">
	import { onDestroy, untrack } from "svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import fade from "#lib/fade.ts"
	import Autopilot from "./Autopilot.svelte"

	const {
		beginJoining,
		domain,
		scheme,
		serverTicket,
		siteName,
		url,
	}: {
		beginJoining(
			joinscripturl: () => string,
			startServer?: boolean
		): () => Promise<void>
		domain: string
		scheme: string
		serverTicket: string
		siteName: string
		url: string
	} = $props()

	let tabData2 = $state(
		untrack(() => TabData(url, ["Manual", "Autopilot"], undefined, "tab2"))
	)

	const loadCommand = $derived(
		`dofile "http://${domain}/game/host?ticket=${serverTicket}"`
	)

	let copiedSuccess = $state(false)
	let copyTimer: ReturnType<typeof setTimeout> | undefined

	onDestroy(() => clearTimeout(copyTimer))

	const copyLoadCommand = async () => {
		try {
			await navigator.clipboard.writeText(loadCommand)
		} catch {
			return
		}
		copiedSuccess = true
		clearTimeout(copyTimer)
		copyTimer = setTimeout(() => (copiedSuccess = false), 4000)
	}
</script>

<h3 class="pb-2">Hosting on {siteName}</h3>
<p>
	To begin hosting your map for everybody to play, you need to make sure
	that you are forwarding the port you wish to run the server on. If you
	are unsure on how to host, there are many resources available online on
	how to port forward on your router.
</p>
<p>
	If you have port forwarded already, it's time to get your server
	running. Below are two methods of hosting &ndash; we recommend using
	Autopilot to get started easily.
</p>
<div class="flex items-start mb-4">
	<TabNav bind:tabData={tabData2} vertical class="pr-4 pl-0" />
	<Tab bind:tabData={tabData2}>
		<p>
			You can host your server by opening your map in
			<span class="px-1">
				<button
					class="btn btn-sm btn-tertiary"
					onclick={beginJoining(
						() => `${scheme}20131+launchmode:ide`
					)}>
					<fa fa-arrow-up-right-from-square></fa>
					Studio
				</button>
			</span>
			and then paste the following command into the command bar:
		</p>
		<code class="pr-2">{loadCommand}</code>
		<button
			onclick={copyLoadCommand}
			class="btn btn-sm btn-secondary py-1.5!"
			aria-label="Copy command to clipboard">
			<fa fa-copy></fa>
		</button>
		{#if copiedSuccess}
			<small
				id="copiedSuccess"
				transition:fade
				class="block text-yellow-500">
				Successfully copied command to clipboard
			</small>
		{/if}
	</Tab>
	<Tab bind:tabData={tabData2}>
		<Autopilot
			{beginJoining}
			{scheme}
			{serverTicket}
			{domain}
			{siteName} />
	</Tab>
</div>
