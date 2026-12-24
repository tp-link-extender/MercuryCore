<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import Place from "#components/Place.svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { formData } from "./home.remote"
	import Status from "./Status.svelte"

	const { data } = $props()

	let { user } = $derived(data)
</script>

<Head name={data.siteName} title={m.common_home()} />

<h1 class="ctnr flex pb-6 my-0 <sm:text-2xl">
	<a
		href="/user/{user.username}"
		class="no-underline flex items-center">
		<User {user} size="6rem" bg="accent" image class="<sm:hidden" />
		<User {user} size="4rem" bg="accent" image class="sm:hidden" />
		<span class="pl-6">
			{data.greet}
		</span>
	</a>
</h1>

<div class="ctnr grid items-start gap-8 lg:grid-cols-[22rem_minmax(0,1fr)] xl:grid-cols-[30rem_minmax(0,1fr)]">
	<div class="card bg-darker rounded-2 p-4 lg:sticky lg:top-4">
		<p>
			{m.account_status_intro()}
		</p>
		<Form
			{formData}
			inline
			nopad
			submit="<fa fa-paper-plane-top></fa>"
			working="...">
			<Input
				{formData}
				inline
				name="status"
				aria-label={m.account_status()}
				placeholder={m.account_status_placeholder()} />
		</Form>
		{#if data.feed.length > 0}
			<div class="flex flex-col gap-3 mt-3 overflow-y-auto -mr-2 pr-2 max-h-80 lg:max-h-[calc(100vh-14rem)]">
				{#each data.feed as status, num (status.id)}
					<div
						in:fade|global={{
							num,
							total: data.feed.length
						}}>
						<Status {status} />
					</div>
				{/each}
			</div>
		{:else}
			<div class="p-4 pb-2">
				{m.account_no_status_posts()}
			</div>
		{/if}
	</div>

	<div class="flex min-w-0 flex-col gap-8">
		<div>
			<div class="flex items-baseline justify-between gap-4 pb-2">
				<h2>{m.nav_friends()}</h2>
				<a href="/friends">{m.account_see_all()}</a>
			</div>
			{#if data.friends.length > 0}
				<div class="flex overflow-x-auto gap-4 pb-2">
					{#each data.friends as friend, num}
						<!-- Larger delay between fades for more items -->
						<span
							in:fade|global={{
								num,
								total: data.friends.length
							}}>
							<User
								user={friend}
								strikeThrough={friend.moderated}
								size="7rem"
								bg="accent"
								bottom />
						</span>
					{/each}
				</div>
			{:else}
				<h3 class="text-center py-6">{m.account_no_friends()}</h3>
			{/if}
		</div>
		<div>
			<div class="flex items-baseline justify-between gap-4 pb-2">
				<h2>{m.account_resume_playing()}</h2>
				<a href="/games">{m.account_browse_games()}</a>
			</div>
			{#if data.places.length > 0}
				<div class="grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-4">
					{#each data.places as place, num}
						<div>
							<Place {place} {num} total={data.places.length} />
						</div>
					{/each}
				</div>
			{:else}
				<h3 class="text-center py-6">{m.account_no_games_played()}</h3>
			{/if}
		</div>
	</div>
</div>
