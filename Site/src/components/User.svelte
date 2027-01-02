<script lang="ts">
	import { headshotUrl } from "#lib/headshots.ts"
	// User profile link component

	import type { ClassValue } from "svelte/elements"
	import { m } from "#lib/paraglide/messages.js"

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
		href,
		image = false,
		bottom = false,
		strikeThrough = false,
		rerender = null,
		size = "2rem",
		bg = "accent2",
		class: class_ = ""
	}: {
		user: BasicUser | string | null
		full?: boolean
		thin?: boolean
		href?: string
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

{#snippet picture(u: BasicUser)}
	<div class="relative">
		<!-- css hell -->
		<div class="status" style="background: {statusColours[u.status]}"></div>
		<div class="pfp" style={pfpstyle}>
			<img
				src={rerender?.avatar || headshotUrl(u.username)}
				loading="lazy"
				alt={u.username}
				class={[
					"rounded-full",
					rerender && "transition-opacity duration-300",
					{ "opacity-50": rerender?.pending }
				]}
				{style} />
		</div>
	</div>
{/snippet}

{#snippet fullName(u: BasicUser)}
	<span class={[
		thin ? "pl-2 text-base" : "pl-4 font-bold",
		{ "line-through": strikeThrough }
	]}>
		{u.username}
	</span>
{/snippet}

{#if user == null}
	<i>{m.transaction_unknown_user()}</i>
{:else if typeof user === "string"}
	<a href="/user/{user}" class={["no-underline text-inherit", class_, { "line-through": strikeThrough }]}>@{user}</a>
{:else if image}
	<div class={["flex", class_, { "items-center": full }]}>
		{@render picture(user)}
		{#if full}
			{@render fullName(user)}
		{/if}
	</div>
{:else}
	<a
		href={href ?? `/user/${user.username}`}
		class={[
			"flex no-underline",
			class_,
			{
				"flex-col": bottom,
				"items-center": full || bottom
			}
		]}>
		{@render picture(user)}
		{#if full}
			{@render fullName(user)}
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

<style lang="postcss">
	.username {
		overflow-wrap: anywhere;
	}
	.pfp {
		@apply rounded-full transition-all duration-200;
		/* a shadow rather than a border, so nothing moves. The avatar background can match what is behind it */
		box-shadow: 0 0 0 1px color-mix(in srgb, var(--grey-text) 30%, transparent);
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
