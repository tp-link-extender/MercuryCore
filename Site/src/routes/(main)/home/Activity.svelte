<script lang="ts">
	import { tick } from "svelte"
	import PostComposer from "#components/PostComposer.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { goto } from "$app/navigation"
	import type { PageData } from "./$types"
	import { formData, getActivity } from "./home.remote"
	import Status from "./Status.svelte"

	const { data }: { data: PageData } = $props()
	// Reset pagination when a new feed arrives without remounting the sort control or composer.
	let activity = $derived({
		failed: false,
		hasMore: data.hasMore,
		loading: false,
		posts: data.feed,
	})
	let feed: HTMLElement

	async function showMore(): Promise<void> {
		const { posts, loading, hasMore } = activity
		const last = posts.at(-1)
		if (loading || !hasMore || !last) return
		const source = data.feed
		activity = { ...activity, failed: false, loading: true }
		try {
			const page = await getActivity({ after: last.id, oldest: data.oldest })
			if (source !== data.feed) return
			activity = { failed: false, hasMore: page.hasMore, loading: false, posts: [...posts, ...page.feed] }
		} catch {
			if (source === data.feed) activity = { ...activity, failed: true, loading: false }
			return
		}
		await tick()
		if (source === data.feed)
			feed?.querySelectorAll("article")[posts.length]?.querySelector("a")?.focus({ preventScroll: true })
	}
</script>

<section class="activity" bind:this={feed}>
	<header class="flex items-center justify-between gap-2">
		<h2>{m.home_activity()}</h2>
		<label class="relative">
			<select
				aria-label={m.home_activity()}
				value={data.oldest ? "oldest" : "newest"}
				onchange={event => goto(event.currentTarget.value === "oldest" ? "/home?sort=oldest" : "/home", { reset: false })}>
				<option value="newest">{m.account_newest_first()}</option>
				<option value="oldest">{m.account_oldest_first()}</option>
			</select>
			<fa class="fa-chevron-down" aria-hidden="true"></fa>
		</label>
	</header>
	<PostComposer {formData} user={data.user} name="status"
		label={m.account_status()} placeholder={m.account_status_placeholder()} />
	{#each activity.posts as status (status.id)}
		<Status {status} />
	{:else}
		<p class="text-center py-4">{m.account_no_status_posts()}</p>
	{/each}
	{#if activity.failed}<p role="alert">{m.home_more_error()}</p>{/if}
	{#if activity.hasMore}
		<button class="load" disabled={activity.loading} onclick={showMore}>
			{activity.loading ? m.common_working() : m.home_more()}
			<fa class="fa-chevron-down" aria-hidden="true"></fa>
		</button>
	{/if}
</section>

<style>
	.activity {
		grid-area: activity;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}
	select {
		appearance: none;
		border: 0;
		background: var(--background);
		color: var(--muted);
		padding: 4px 20px 4px 0;
		font-size: 14px;
		cursor: pointer;
	}
	label fa { position: absolute; right: 2px; top: 50%; translate: 0 -50%; pointer-events: none; font-size: 10px; }
	.load {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		font-weight: 550;
		font-size: 14px;
		background: var(--accent);
		color: var(--link);
		border: 1px solid var(--accent2);
		border-radius: var(--rounding);
		min-height: 44px;
		cursor: pointer;
		overflow-anchor: none;
	}
	.load:hover { background: var(--accent1); }
	.load fa { font-size: 10px; }
	@media (max-width: 1023px) {
		.activity { gap: 9px; }
		select { font-size: 12px; }
	}
</style>
