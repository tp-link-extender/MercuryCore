<script lang="ts">
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import Libraries from "./Libraries.svelte"
	import Padlock from "./Padlock.svelte"
	import Pagepart from "./Pagepart.svelte"
	import Screenshots from "./Screenshots.svelte"

	const { data } = $props()

	let top: HTMLElement
	let first: HTMLElement
	let scrollY = $state(0)

	const downScroll = () => first.scrollIntoView({ behavior: "smooth" })
	const upScroll = () => top.scrollIntoView({ behavior: "smooth" })

	const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
</script>

<Head
	name={data.siteName}
	title={m.footer_about()}
	description={data.longTagline
		? m.public_about_description_tagline({
				siteName: data.siteName,
				tagline: data.longTagline
			})
		: m.public_about_description({ siteName: data.siteName })} />

<svelte:window bind:scrollY />

<div bind:this={top} id="top" class="absolute top-0"></div>

<Pagepart class="cubes pb-60">
	<div
		class="pointer-events-none flex flex-col justify-center items-center relative h-70vh">
		<h1 class="text-16 font-bold">{data.siteName}</h1>
		{#if data.longTagline}
			<p>{data.longTagline}</p>
		{/if}
		{#if data.tagline}
			<h3
				class="p-3 py-1 rounded-2 font-bold text-lg! bg-neutral-5 opacity-75">
				{data.tagline}
			</h3>
		{/if}
	</div>

	<div class="absolute left-1/2 top-4/5 translate-x--1/2">
		<button
			class="btn light-text left-1/2 text-3rem z-3"
			aria-label={m.public_about_scroll_down()}
			onclick={downScroll}
			style="opacity: {clamp01((500 - scrollY) / 300)}">
			↓
		</button>
	</div>
	<button
		class="btn light-text fixed pb-4 bottom-0 right-0 z-10 text-2rem"
		aria-label={m.public_about_scroll_up()}
		onclick={upScroll}
		style="opacity: {clamp01((scrollY - 500) / 300)}">
		<fa fa-circle-chevron-up></fa>
	</button>
</Pagepart>

<div bind:this={first} id="first"></div>

<Pagepart class="px-12 mx-auto <lg:pb-50">
	<div class="lg:flex gap-6 items-center">
		<div class="lg:max-w-150">
			<h2>{m.public_about_experience_heading()}</h2>
			<h3>{m.public_about_features_heading()}</h3>
			<p>
				{m.public_about_website({ siteName: data.siteName })}
			</p>
			<h3>{m.public_about_possibilities_heading()}</h3>
			<p>
				{m.public_about_features({ siteName: data.siteName })}
			</p>
			<ul>
				<li>{m.public_about_feature_catalog()}</li>
				<li>{m.public_about_feature_interface()}</li>
				<li>{m.public_about_feature_places()}</li>
				<li>
					{m.public_about_feature_community({ siteName: data.siteName })}
				</li>
			</ul>
			<h3>{m.public_about_nostalgia_heading()}</h3>
			<p>
				{m.public_about_client({ siteName: data.siteName })}
			</p>
		</div>
		<div class="w-full h-80 min-w-[min(40vw,40rem)] <lg:pt-50 relative">
			<Screenshots />
		</div>
	</div>
</Pagepart>

<Pagepart class="px-12 mx-auto <lg:pb-50">
	<div class="lg:flex gap-6 items-center">
		<div class="w-full h-150 min-w-100 mb--25 flex justify-center">
			<Padlock />
		</div>
		<div class="lg:max-w-180">
			<h2>{m.public_about_security_heading()}</h2>
			<h3>{m.public_about_data_protection_heading()}</h3>
			<p>
				{m.public_about_data_protection()}
			</p>
			<h3>{m.public_about_vulnerability_heading()}</h3>
			<p>
				{m.public_about_vulnerability({ siteName: data.siteName })}
			</p>
		</div>
	</div>
</Pagepart>

<Pagepart class="px-12 mx-auto <lg:pb-50">
	<div class="lg:flex gap-6 items-center">
		<div class="lg:max-w-300">
			<h2>{m.public_about_transparency_heading()}</h2>
			<div class="grid grid-cols-2 gap-6">
				<div>
					<h3>{m.public_about_developers_heading()}</h3>
					<p>
						{m.public_about_developers({ siteName: data.siteName })}
					</p>
				</div>
				<div>
					<h3>{m.public_about_community_heading()}</h3>
					<p>
						{m.public_about_community()}
					</p>
				</div>
			</div>
		</div>
	</div>
</Pagepart>

<Pagepart class="px-12 mx-auto pb-100">
	<div class="lg:flex gap-6 items-center">
		<div class="w-full h-140 min-w-[min(40vw,40rem)] <lg:mb--20 relative">
			<Libraries />
		</div>
		<div class="lg:max-w-150 <lg:pt-60">
			<h2>{m.public_about_development_heading()}</h2>
			<h3>{m.public_about_libraries_heading()}</h3>
			<p>
				{m.public_about_libraries({ siteName: data.siteName })}
			</p>
			<h3>{m.public_about_optimisation_heading()}</h3>
			<p>
				{m.public_about_optimisation({ siteName: data.siteName })}
			</p>
		</div>
	</div>
</Pagepart>

<Pagepart class="pb-60">
	<div class="flex flex-col justify-center items-center relative">
		<h1 class="text-16 font-bold">{data.siteName}</h1>
		{#if data.longTagline}
			<p>{data.longTagline}</p>
		{/if}
		{#if !data.user}
			<a
				href="/register"
				class="btn btn-sm btn-primary inline no-underline">
				<b>{m.nav_register()}</b>
				→
			</a>
		{/if}
	</div>
</Pagepart>

<style lang="postcss">
	:not(.cubes) {
		& h2 {
			font-size: 2.6rem;
			padding-bottom: 1rem;
			font-weight: 600;
			text-decoration: underline #8b52ff;
		}
		& h3 {
			font-size: 1.5rem;
		}
	}
	p {
		padding-left: 1rem;
	}
	p,
	ul {
		font-size: 1.35rem;
		font-weight: 330;
		@apply text-neutral-3;
	}
</style>
