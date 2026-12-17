<script lang="ts">
	import nprogress from "nprogress"
	import { onMount, untrack } from "svelte"
	import User from "#components/User.svelte"
	import { dismissForm } from "#lib/notifications.remote.ts"
	import { statusPing } from "#lib/session.remote.ts"
	import { navigating } from "$app/state"

	import "../nprogress.css"
	import "../global.css"
	import "../icons.css"
	import "../styles/dropdown.css"
	import "../styles/tooltip.css"
	import "uno.css"

	const { data, children } = $props()

	let user = $derived(data.user)

	// Settings for nprogress, the loading bar shown at the top of the page when navigating
	nprogress.configure({ showSpinner: false })

	let timeout: Timer | null
	const stopTimeout = () => {
		if (!timeout) return
		clearTimeout(timeout)
		timeout = null
	}
	// 100ms is the minimum time the loading bar will be shown
	$effect(() => {
		if (!navigating || navigating.willUnload == null) return
		stopTimeout()
		if (navigating.type === "goto") {
			// TODO: hack to prevent redirects from showing the bar
			nprogress.done()
			return
		}

		timeout = setTimeout(nprogress.start, 100)
		void navigating.complete.then(() => {
			stopTimeout()
			nprogress.done()
		})
	})

	async function ping() {
		// Keep the user's online status up to date
		if (!user) return

		// Save to localStorage so we don't ping multiple times if the user has multiple tabs open
		const lastPing = localStorage.getItem("lastPing")
		if (lastPing && Date.now() - Number(lastPing) < 30e3) return
		await statusPing()
		localStorage.setItem("lastPing", Date.now().toString())
	}
	onMount(() => setInterval(ping, 30e3))

	const notificationNotes: { [_: string]: string } = Object.freeze({
		AssetApproved: "Asset approval",
		AssetComment: "Comment on your asset",
		AssetCommentReply: "Reply to your comment",
		Follower: "New follower",
		ForumMention: "Mention",
		ForumPost: "New forum post",
		ForumPostReply: "Reply to your post",
		ForumReplyReply: "Reply to your reply",
		FriendRequest: "Friend request",
		ItemPurchase: "Item purchased",
		Message: "New message",
		NewFriend: "New friend"
	})

	const unreadNotifications = $derived(data.notifications.filter(n => !n.read))
	const notification = $derived(unreadNotifications[0])
	const remaining = $derived(unreadNotifications.length - 1)
</script>

<svelte:head>
	<meta charset="utf-8" />
	<meta name="theme-color" content="#0f0e11" />
	<meta name="viewport" content="width=device-width, initial-scale=1" />
	<link rel="icon" href="/assets/favicon" />

	<!-- todo: document analytics setup -->
	<!-- {#if !dev}
		<script
			defer
			data-domain={data.domain}
			src="https://analytics.{data.domain}/js/script.js"></script>
	{/if} -->
</svelte:head>

<!-- Toast notifications -->
{#if notification}
	<div class="notification-toast fixed end-0 z-10 w-full max-w-110 p-4 pointer-events-none">
		<div class={[
			"notification-stack pointer-events-auto",
			{ "has-more": remaining > 0, "has-several": remaining > 1 }
		]}>
			{#key notification.id}
				<div class="bg-darker light-text rounded-2" role="alert">
					<div class="bg-a flex items-start gap-3 p-2 rounded-t-2">
						<User
							user={notification.sender}
							size="1.6rem"
							bg="background"
							class="shrink-0" />
						<div class="min-w-0 flex-1">
							<strong class="block">{notificationNotes[notification.type] ?? notification.type}</strong>
							{#if remaining > 0}
								<a
									href="/notifications"
									data-sveltekit-preload-data="off"
									class="grey-text block text-xs no-underline hover:underline">
									and {remaining} more
								</a>
							{/if}
						</div>
						<small class="grey-text text-right">
							{notification.created.toLocaleString()}
						</small>
						{const dismiss = untrack(() => dismissForm.for(notification.id))}
						<form {...dismiss}>
							<button
								class="btn p-0 px-1 text-white hover:text-neutral-500"
								aria-label="Dismiss notification">
								<fa fa-xmark-large></fa>
							</button>
						</form>
					</div>
					<a
						href={notification.link}
						class="light-text p-5 no-underline block rounded-2">
						{notification.note}
					</a>
				</div>
			{/key}
		</div>
	</div>
{/if}

{@render children()}

<style>
	.notification-toast {
		bottom: var(--bottom-nav-height, 0px);
	}

	.notification-stack {
		position: relative;
		isolation: isolate;
	}
	.has-more {
		padding-block-end: 0.375rem;
	}
	.has-several {
		padding-block-end: 0.75rem;
	}
	.has-more::before,
	.has-several::after {
		content: "";
		position: absolute;
		block-size: 1.5rem;
		border-radius: 0 0 0.5rem 0.5rem;
		pointer-events: none;
	}
	.has-more::before {
		inset-inline: 0.5rem;
		inset-block-end: 0;
		background: var(--accent2);
		z-index: -1;
	}
	.has-several::before {
		inset-block-end: 0.375rem;
	}
	.has-several::after {
		inset-inline: 1rem;
		inset-block-end: 0;
		background: var(--accent1);
		z-index: -2;
	}
</style>
