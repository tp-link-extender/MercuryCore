<script lang="ts">
	import { VERSION } from "@sveltejs/kit"
	import Head from "#components/Head.svelte"
	import LocaleSwitcher from "#components/LocaleSwitcher.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import Waves from "../Waves.svelte"

	const { data } = $props()

	let systems = $derived([
		{
			err: "",
			name: "Mercury Core",
			ok: true,
			success: [
				m.check_running(),
				`SvelteKit ${VERSION}`,
				m.check_dev_mode()
			]
		},
		{
			err: "",
			name: m.check_database(),
			ok: true,
			success: [m.check_connected_database({ database: data.database })]
		},
		{
			err: m.check_unable_connect(),
			name: m.check_economy_service(),
			ok: data.economyOk,
			success: [m.check_connected_ledger()]
		}
	])
	let working = $derived(systems.every(s => s.ok))
</script>

<Head
	name={data.siteName}
	title={m.check_service_check()}
	description={data.siteName} />

<div class="fixed top-4 end-4 z-10">
	<LocaleSwitcher class="bg-transparent light-text border-0" />
</div>

<div id="gradientbg" class="w-full h-full fixed"></div>

<canvas id="gradientcanvas" class="w-full h-full fixed"></canvas>

<Waves reverse />

<div
	class="grid md:grid-cols-[3fr_2fr] justify-center px-6 absolute w-full max-w-250 absolute left-1/2 -translate-x-1/2 pt-25vh">
	<div class="flex flex-col flex-wrap justify-center">
		<h1 class="font-bold text-14">
			Mercury <span class="opacity-50">Core</span>
		</h1>
		<div class="py-6">
			{#each systems as { name, ok, success, err }}
				<div class="flex items-center py-3">
					<fa
						class="text-4xl {ok
							? 'fa-check-circle text-emerald-500'
							: 'fa-circle-ellipsis text-neutral-300'}">
					</fa>
					<div class="pl-4">
						<div class=" light-text text-7 font-500 line-height-5">
							{name}
						</div>
						<p class="p-0">
							{#if ok}
								{#each success as stat, i}
									<small
										class="text-3.5 font-500 pr-1 {i % 2 ==
										0
											? 'opacity-60'
											: 'text-emerald-200'}">
										{stat}
									</small>
								{/each}
							{:else}
								<small class="text-3.5 font-500 text-red-200">
									{err}
								</small>
							{/if}
						</p>
					</div>
				</div>
			{/each}
		</div>
		<div class="inline pb-2">
			<a
				type="button"
				href="/login"
				class="btn btn-sm btn-secondary inline">
				<b>{m.nav_login()}</b>
				<fa fa-right-to-bracket class="pl-1"></fa>
			</a>
			<a
				type="button"
				href="/register"
				class="btn btn-sm btn-primary inline">
				<b>{m.nav_register()}</b>
				<fa fa-plus class="pl-1"></fa>
			</a>
		</div>
	</div>
	{#if working}
		<div class="flex justify-center pt-9">
			<p class="font-normal text-4 pt-9 max-w-50">
				{m.check_working_intro()}
			</p>
			<img
				src="/landing/working.svg"
				alt={m.check_alonso_alt()}
				class="w-35" />
		</div>
	{/if}
</div>

<style>
	#gradientbg {
		background: linear-gradient(
			10deg,
			#6c2fb9,
			#161a92,
			#2b0574,
			#060e25 30%,
			var(--darker) 80%
		);
	}
</style>
