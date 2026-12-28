<script lang="ts">
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import {
		bodyPartTabTypes,
		catalogTabTypes,
		characterTabTypes,
	} from "#lib/assetTypes.ts"
	import { brickColours, brickNames, brickToHex } from "#lib/brickColours.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { tabLabel } from "#lib/tabLabel.ts"
	import AvatarItem from "./AvatarItem.svelte"
	import { paintForm, regenForm } from "./character.remote"
	import { emptyMessage } from "./emptyMessage.ts"

	const { data } = $props()

	let { user } = $derived(data)

	// Every render is requested server-side, so a changing query string shows the new one instead of the browser's cached copy
	let avatarVersion = $state(0)
	const avatarUrl = $derived(
		`/api/avatar/${user.username}-body?r=${avatarVersion}`
	)

	// swatch forms are created up front so their pending state can be watched together
	const paintForms: { [_: string]: ReturnType<typeof paintForm.for> } = {}
	for (const part of ["Head", "LeftArm", "LeftLeg", "RightArm", "RightLeg", "Torso"])
		for (const colour of brickColours)
			paintForms[`${part}-${colour}`] = paintForm.for(`${part}-${colour}`)

	// the version must only bump once a render has actually finished server-side: bumping on submit fetches the old avatar and caches it under the new URL
	let avatarPending = false
	$effect(() => {
		const pending =
			regenForm.pending > 0 ||
			Object.values(paintForms).some(f => f.pending > 0)
		if (avatarPending && !pending) avatarVersion++
		avatarPending = pending
	})

	let tabData = $state(
		untrack(() =>
			TabData(data.url, Object.keys(characterTabTypes), undefined, "tab", [
				{ name: "Body parts", tabs: Object.keys(bodyPartTabTypes) }
			])
		)
	)

	const bodyParts: { [_: string]: number } = $state(
		untrack(() => ({
			Head: data.bodyColours.Head,
			LeftArm: data.bodyColours.LeftArm,
			LeftLeg: data.bodyColours.LeftLeg,
			RightArm: data.bodyColours.RightArm,
			RightLeg: data.bodyColours.RightLeg,
			Torso: data.bodyColours.Torso
		}))
	)
	const bodyPartPopovers: { [_: string]: HTMLDivElement } = $state({})
	const styles: { [_: string]: string } = Object.freeze({
		Head: "left-17 size-12",
		LeftArm: "left-0 top-14 h-22 w-10",
		LeftLeg: "left-12 top-38 h-22 w-10",
		RightArm: "left-36 top-14 h-22 w-10",
		RightLeg: "left-24 top-38 h-22 w-10", 
		Torso: "left-12 top-14 size-22"
	})

	const bodyPartText: {
		[_: string]: { label(): string; choose(): string }
	} = Object.freeze({
		Head: { choose: m.asset_choose_colour_head, label: m.asset_body_part_head },
		LeftArm: { choose: m.asset_choose_colour_left_arm, label: m.asset_body_part_left_arm },
		LeftLeg: { choose: m.asset_choose_colour_left_leg, label: m.asset_body_part_left_leg },
		RightArm: { choose: m.asset_choose_colour_right_arm, label: m.asset_body_part_right_arm },
		RightLeg: { choose: m.asset_choose_colour_right_leg, label: m.asset_body_part_right_leg },
		Torso: { choose: m.asset_choose_colour_torso, label: m.asset_body_part_torso },
	})

	// tabs that exist in the catalog; the rest (Heads, Torso, limbs, Body parts) have no catalog tab to link to
	const catalogTabs = new Set(Object.keys(catalogTabTypes))

	let assets = $derived(
		data.assets.filter(a =>
			tabData.currentTab === "Recent"
				? true
				: tabData.currentTab === "Body parts"
					? // all body part types at once
						Object.values(bodyPartTabTypes).includes(a.type)
					: a.type === characterTabTypes[tabData.currentTab]
		)
	)
</script>

<Head name={data.siteName} title={m.nav_character()} />

<div class="ctnr light-text">
	<h1>{m.nav_character()}</h1>
	<div class="grid lg:grid-cols-4 gap-4 pt-6">
		<div class="<md:col-span-3 flex <sm:flex-col lg:flex-col gap-4">
			<div class="card w-full p-4">
				<form {...regenForm}>
					<button
						class="btn btn-secondary w-full"
						disabled={regenForm.pending > 0}>
						<fa
							fa-rotate
							class={[{ "animate-spin": regenForm.pending > 0 }]}></fa>
						{regenForm.pending > 0 ? m.asset_regenerating() : m.asset_regenerate()}
					</button>
				</form>
				{#if regenForm.result?.rendered === false}
					<p class="text-red-600 pt-2 text-center">
						{m.asset_avatar_render_failed()}
					</p>
				{/if}
				<img
					alt={m.asset_your_character()}
					class={[
						"w-full transition-opacity duration-300",
						{ "opacity-50": regenForm.pending > 0 }
					]}
					src={avatarUrl} />
			</div>
			<div class="card w-full p-4">
				{m.asset_body_colours()}
				<div class="flex justify-center pt-4">
					<div class="relative h-60 w-46">
						{#each Object.keys(bodyParts) as bodyPart}
							<button
								popovertarget={bodyPart}
								style="background-color: #{brickToHex[
									bodyParts[bodyPart]
								]}"
								class="btn bodyPart absolute p-0 {styles[
									bodyPart
								]}"
								aria-label={bodyPartText[bodyPart].label()}>
							</button>
						{/each}
					</div>
				</div>
			</div>
		</div>
		<div class="col-span-3">
			<TabNav bind:tabData labelForTab={tabLabel} justify syncUrl />
			{#if assets.length > 0}
				<div
					class="grid xl:grid-cols-6 sm:grid-cols-4 grid-cols-3 gap-4">
					{#each assets as asset, num}
						<AvatarItem
							{asset}
							{num}
							total={assets.length}
							bumpAvatar={() => avatarVersion++} />
					{/each}
				</div>
			{:else if tabData.currentTab === "Recent"}
				<h2 class="pt-12 text-center">{m.asset_none_recent()}</h2>
			{:else}
				<h2 class="pt-12 text-center">
					{emptyMessage(tabData.currentTab)}
				</h2>
				{#if catalogTabs.has(tabData.currentTab)}
					<h3 class="pt-4 text-center">
						{m.asset_head_to_before()}
						<a href="/catalog?tab={tabData.currentTab}">{m.nav_catalog()}</a>
						{m.asset_head_to_after()}
					</h3>
				{/if}
			{/if}
		</div>
	</div>
</div>

{#each Object.keys(bodyParts) as bodyPart}
	<div
		bind:this={bodyPartPopovers[bodyPart]}
		id={bodyPart}
		popover="auto"
		class="light-text p-4">
		<h1 class="text-lg pb-2">{bodyPartText[bodyPart].choose()}</h1>
		<div class="text-left max-w-108 flex flex-wrap gap-2">
			{#each brickColours as colour}
				{const swatchForm = $derived(paintForms[`${bodyPart}-${colour}`])}
				<form
					{...swatchForm}
					onsubmit={() => {
						bodyParts[bodyPart] = colour
						bodyPartPopovers[bodyPart].hidePopover()
					}}
					class="inline">
					<input
						{...swatchForm.fields.p.as("hidden", bodyPart)} />
					<input
						{...swatchForm.fields.c.as(
							"hidden",
							colour.toString()
						)} />
					<button
						class="btn colour size-10"
						style="background-color: #{brickToHex[colour]}"
						{@attach tooltip}
						aria-label={brickNames[colour]}>
					</button>
				</form>
			{/each}
		</div>
	</div>
{/each}

<style>
	.card {
		border: 1px solid var(--accent2);
	}

	.bodyPart {
		border-radius: 3px;
		&:first-child {
			border-radius: 12px;
		}
	}

	.bodyPart,
	.colour {
		transition: all 0.2s ease-out;
		&:hover {
			filter: brightness(70%);
		}
	}
</style>
