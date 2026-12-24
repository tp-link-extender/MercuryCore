<script lang="ts">
	import Head from "#components/Head.svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()

	let { user } = $derived(data)
</script>

<Head name={data.siteName} title={m.nav_forum()} />

<div class="ctnr light-text flex flex-col gap-4">
	<h1 class="pb-6">{m.nav_forum()}</h1>
	{#if data.categories.length > 0}
		{#each data.categories as category, num}
			<div
				in:fade|global={{ num, total: data.categories.length }}
				class="category card bg-darker p-4">
				<div class="flex flex-wrap">
					<a
						class="light-text flex w-full lg:w-3/4 md:w-7/12 no-underline"
						href="/forum/{encodeURIComponent(category.name)}">
						<div class="w-3/4">
							<h2>
								{category.name}
							</h2>
							{category.description}
						</div>
						<h3 class="w-1/4">
							{#if !category.postCount}
								{m.social_no_posts()}
							{:else if category.postCount == 1}
								{m.social_one_post()}
							{:else}
								{m.social_post_count({
									count: category.postCount,
								})}
							{/if}
						</h3>
					</a>
					<div class="w-full lg:w-1/4 md:w-5/12">
						{#if category.latestPost}
							{const content = $derived(category.latestPost.currentContent)}
							<a
								href="/comment/{category.latestPost.id}"
								class="light-text no-underline">
								{m.social_latest_post()}
								<h3>
									{content.slice(0, 30)}{content.length > 30
										? "..."
										: ""}
								</h3>
							</a>
							<span class="flex gap-2">
								{m.social_by()}
								<User
									user={category.latestPost.author}
									full
									thin
									size="1.5rem" />
							</span>
						{/if}
					</div>
				</div>
			</div>
		{/each}
	{:else}
		<h2 class="pt-6 text-center">
			{m.social_forum_empty()}
		</h2>
		{#if user.permissionLevel === 5}
			<h3 class="text-center">
				{@html m.social_forum_empty_create({
					link: "/forum/create/category",
				})}
			</h3>
		{/if}
	{/if}
</div>

<style>
	.category {
		border: 1px solid var(--accent2);
		transition: all 0.3s ease-out;
	}
</style>
