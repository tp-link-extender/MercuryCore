<script lang="ts">
	// User profile link component

	import type { ClassValue } from "svelte/elements"

	const statusColours = Object.freeze({
		Offline: "transparent", 
		Online: "#3459e6",
		// 8 months late lmao
		Playing: "#238560"
	})
	const transitionBackgrounds = Object.freeze({
		accent: "accent1",
		accent1: "accent2",
		accent2: "accent3",
		accent3: "accent2", 
		background: "accent",
		darker: "background"
	})

	const {
		user,
		full = false,
		thin = false,
		image = false,
		bottom = false,
		strikeThrough = false,
		rerender = null,
		size = "2rem",
		bg = "accent2",
		class: class_ = ""
	}: {
		user: BasicUser | string
		full?: boolean
		thin?: boolean
		image?: boolean
		bottom?: boolean
		strikeThrough?: boolean
		rerender?: {
			avatar?: string
			pending?: boolean
		} | null // Used on profile page for rerender button
		size?: string
		bg?: keyof typeof transitionBackgrounds
		class?: ClassValue
	} = $props()

	let style = $derived(
		`width: ${size}; max-width: ${size}; height: ${size}; min-height: ${size}`
	)
	let style2 = $derived(`${style}; background: var(--${bg})`)
	let pfpstyle = $derived(
		`${style2}; --hover: var(--${transitionBackgrounds[bg]})`
	)
</script>

{#if typeof user === "string"}
	<a href="/user/{user}" class={["no-underline text-inherit", class_, { "line-through": strikeThrough }]}>@{user}</a>
{:else if image}
	<div class={["flex", class_, { "items-center": full }]}>
		<div class="relative">
			<!-- css hell -->
			<div
				class="status"
				style="background: {statusColours[user.status]}">
			</div>
			<div class="pfp" style={pfpstyle}>
				{#if rerender}
					<img
						src={rerender.avatar || `/api/avatar/${user.username}`}
						loading="lazy"
						alt={user.username}
						class={[
							"transition-opacity duration-300 rounded-full rounded-t-0",
							{ "opacity-50": rerender.pending }
						]}
						{style} />
				{:else}
					<img
						src="/api/avatar/{user.username}"
						loading="lazy"
						alt={user.username}
						class="rounded-full rounded-t-0"
						{style} />
				{/if}
			</div>
		</div>
		{#if full}
			<span class={[
				thin ? "pl-2 text-base" : "pl-4 font-bold",
				{ "line-through": strikeThrough }
			]}>
				{user.username}
			</span>
		{/if}
	</div>
{:else}
	<a
		href="/user/{user.username}"
		class={[
			"flex no-underline",
			class_,
			{
				"flex-col": bottom,
				"items-center": full || bottom
			}
		]}>
		<div class="relative">
			<div
				class="status"
				style="background: {statusColours[user.status]}">
			</div>
			<div class="pfp" style={pfpstyle}>
				<img
					src="/api/avatar/{user.username}"
					loading="lazy"
					alt={user.username}
					class="rounded-full rounded-t-0"
					{style} />
			</div>
		</div>
		{#if full}
			<span class={[
				thin ? "pl-2 text-base" : "pl-4 font-bold",
				{ "line-through": strikeThrough }
			]}>
				{user.username}
			</span>
		{:else if bottom}
			<span
				class={[
					"username pt-2 text-center",
					{ small: user.username?.length > 15, "line-through": strikeThrough }
				]}
				style="max-width: {size}">
				{user.username}
			</span>
		{/if}
	</a>
{/if}

<style>
	.username {
		overflow-wrap: anywhere;
	}
	.pfp {
		@apply rounded-full transition-all duration-200;
	}
	/* sus */
	:global(a):hover .pfp {
		background: var(--hover) !important;
	}

	img,
	.status {
		position: absolute;
	}
	.status {
		z-index: 1;
		border-radius: 50%;
		bottom: 5%;
		right: 5%;
		width: 20%;
		aspect-ratio: 1;
	}
</style>
