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

	let notifications = $derived(data.notifications.filter(n => !n.read))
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
<div class="max-w-110 fixed bottom-0 end-0 p-4 flex flex-col gap-4 z-10">
	{#each notifications as notification (notification.id)}
		<div
			class="show bg-darker light-text rounded-2"
			role="alert"
			aria-live="assertive"
			aria-atomic="true">
			<div class="bg-a light-text flex p-2 rounded-t-2">
				<a
					href="/user/{notification.sender.username}"
					class="light-text flex gap-3 items-center w-full no-underline">
					<User
						user={notification.sender}
						size="1.6rem"
						bg="background"
						image />
					<strong>
						{notificationNotes[notification.type]}
					</strong>
					<small class="grey-text pr-4">
						{notification.created.toLocaleString()}
					</small>
				</a>
				{const dismiss = untrack(() => dismissForm.for(notification.id))}
				<form {...dismiss}>
					<button
						class="btn p-0 px-1 text-white hover:text-neutral-500"
						aria-label="Close">
						<fa fa-xmark-large></fa>
					</button>
				</form>
			</div>
			<a
				href={notification.link}
				class="light-text p-3 no-underline block rounded-2">
				{notification.note}
			</a>
		</div>
	{/each}
</div>

{@render children()}
