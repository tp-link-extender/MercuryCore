<script lang="ts">
	import Breadcrumbs from "#components/Breadcrumbs.svelte"
	import Head from "#components/Head.svelte"
	import Pagination from "#components/Pagination.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { page } from "$app/state"
	import { likeForm } from "../../like.remote"
	import { getCategory } from "./category.remote"
	import ForumPost from "./ForumPost.svelte"

	const { data } = $props()
	const category = $derived(
		getCategory({
			name: data.categoryName,
			page: page.url.searchParams.get("p") || "1",
		})
	)
</script>

<!-- no, there is unfortunately no alternative -->
{#if true}
	{const { name, posts, pages } = $derived(await category)}
	<Head name={data.siteName} title={m.social_category_title({ name })} />

	<div class="ctnr">
		<Breadcrumbs path={[[m.nav_forum(), "/forum"]]} final={name} />

		<h1 class="pb-8">
			{m.social_category_heading({ name })}
			<span class="pl-6">
				<a
					href="/forum/create?category={encodeURIComponent(name)}"
					class="btn btn-primary">
					<fa fa-file class="pr-2"></fa>
					{m.social_create_post()}
				</a>
			</span>
		</h1>
		{#if posts.length > 0}
			<div class="flex flex-col gap-4">
				{#each posts as post, num (post.id)}
					<!-- Make sure to put this in an @const here, and separate it from the .enhance() call in the component property, or else ALL HELL WILL BREAK LOOSE -->
					{const likePost = $derived(likeForm.for(post.id))}

					<ForumPost
						likeForm={likePost}
						{num}
						{post}
						total={posts.length} />
				{/each}
			</div>
			{#key page.url}
				<Pagination totalPages={pages} />
			{/key}
		{:else}
			<h2 class="text-center">{m.social_category_empty()}</h2>
			<h3 class="pt-4 text-center">{m.social_category_empty_prompt()}</h3>
		{/if}
	</div>
{/if}
