<script lang="ts">
	import Accordion from "#components/Accordion.svelte"
	import AccordionItem from "#components/AccordionItem.svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import FormIssues from "#components/forms/FormIssues.svelte"
	import Head from "#components/Head.svelte"
	import ReportButton from "#components/ReportButton.svelte"
	import RTV from "#components/RTV.svelte"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import fade from "#lib/fade.ts"
	import { rerenderForm } from "#lib/interactions.remote.ts"
	import { m } from "#lib/paraglide/messages.js"
	import permissionLevels from "#lib/permissionLevels.ts"
	import Inventory from "../../inventory/Inventory.svelte"
	import Interactions from "./Interactions.svelte"
	import ProfilePlace from "./ProfilePlace.svelte"

	const { data } = $props()

	let { user } = $derived(data)

	let perms = $derived(permissionLevels(data.permissionLevel))
	const strikeThrough = $derived(user.permissionLevel >= 3 && data.moderated)
	const moderation = $derived(data.moderation)
	const moderationAlert = $derived.by(() => {
		if (!moderation) return []

		// Keep the translated markup separate from moderator-supplied text so Svelte can render all values safely.
		const placeholders = { moderator: "{moderator}" }
		const banMessage =
			new Date(moderation.timeEnds).getTime() > Date.now()
				? m.profile_moderation_ban
				: m.profile_moderation_ban_ended
		const message =
			moderation.type === "Ban"
				? banMessage({ ...placeholders, date: "{date}" })
				: moderation.type === "Termination"
					? m.profile_moderation_termination(placeholders)
					: m.profile_moderation_warning(placeholders)
		const values: { [_: string]: string } = {
			"{moderator}": moderation.moderator
		}
		return message.split(/<\/?strong>/).map((part, index) => ({
			bold: index % 2 === 1,
			endDate: part === "{date}" && moderation.type === "Ban" ? moderation.timeEnds : undefined,
			moderator: part === "{moderator}",
			text: Object.hasOwn(values, part) ? values[part] : part
		}))
	})

	// The link's text is marked inside the message, so the sentence can be translated as a whole
	const addDescription = $derived(m.account_add_description().split(/<\/?link>/))

	const rerenderFormFor = $derived(rerenderForm.for(data.username))
	const rerenderState = $derived({
		avatar: rerenderFormFor.result?.avatar,
		pending: rerenderFormFor.pending > 0,
	})

	// toSorted leaves the props array unmutated during render
	const latestComments = $derived(
		data.comments.toSorted(
			(a, b) => b.created.getTime() - a.created.getTime()
		)
	)
</script>

{#snippet groupList(title: string, groups: typeof data.groups)}
	<div class="pt-6">
		<h2>{title}</h2>
		{#each groups as group, num}
			<div class="py-2">
				<a
					in:fade={{ num, total: groups.length }}
					class="card bg-darker no-underline"
					href="/groups/{group.id}">
					<div class="p-2">
						<span class="float-start">
							{group.name}
						</span>
						<span class="float-end">
							<fa fa-user class="opacity-75"></fa>
							{group.memberCount}
						</span>
					</div>
				</a>
			</div>
		{/each}
	</div>
{/snippet}

<Head name={data.siteName} title={data.username} />

<div class="ctnr">
	{#if moderation}
		<div class="pb-4">
			<div class="alert alert-red break-words text-white" role="alert">
				{#each moderationAlert as part}
					{#if part.bold}
						<strong class="underline decoration-dotted decoration-gray-400 decoration-1 underline-offset-3">{#if part.moderator}<a href="/user/{encodeURIComponent(part.text)}" class="text-white no-underline">{part.text}</a>{:else if part.endDate}<Time date={part.endDate} />{:else}{part.text}{/if}</strong>
					{:else}{part.text}{/if}
				{/each}
				{" "}<button
					type="button"
					class="text-white no-underline cursor-pointer bg-transparent border-0 p-0"
					style="font: inherit; font-weight: bold"
					popovertarget="moderation-reason">
					{m.profile_moderation_see_reason()}
				</button>
			</div>
		</div>
		{#key data.username}
			<div
				id="moderation-reason"
				class="light-text p-4 max-w-120"
				popover="auto"
				role="dialog"
				aria-labelledby="moderation-reason-title">
				<h2 id="moderation-reason-title" class="text-xl font-bold pb-4">
					{m.profile_moderation_reason_title({ username: data.username })}
				</h2>
				<p class="whitespace-pre-wrap break-words mb-0">{moderation.note}</p>
			</div>
		{/key}
	{/if}
	<div class="card bg-darker p-4 lg:p-6">
		<div class="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-2 lg:grid-cols-[auto_1fr_auto] lg:gap-x-6">
			<div class="row-span-2">
				<div class="hidden lg:block">
					<User
						user={data}
						size="7rem"
						bg="accent"
						image
						rerender={rerenderState} />
				</div>
				<div class="lg:hidden">
					<User
						user={data}
						size="6rem"
						bg="accent"
						image
						rerender={rerenderState} />
				</div>
			</div>
			<div class="flex min-w-0 justify-between gap-2 lg:col-span-2">
				<div class="flex min-w-0 flex-wrap items-center gap-2">
					<h1 class={["min-w-0 break-words mb-0", { "line-through": strikeThrough }]}>
						{data.username}
					</h1>
					{#if data.follower}
						<span class="grey-text bg-a px-2 rounded">
							{m.account_follows_you()}
						</span>
					{/if}
				</div>
				<b class="self-start" style="color: {perms[0]}">
					<fa class="{perms[1]} pr-1"></fa>
					{perms[2]}
				</b>
			</div>
			<div id="interactions" class="flex flex-wrap gap-x-6 gap-y-2">
				<a
					href="/user/{data.username}/friends"
					class="light-text text-center no-underline">
					{m.nav_friends()}
					<h2>
						{data.friendCount}
					</h2>
				</a>
				<a
					href="/user/{data.username}/followers"
					class="light-text text-center no-underline">
					{m.account_followers()}
					<h2>
						{data.followerCount}
					</h2>
				</a>
				<a
					href="/user/{data.username}/following"
					class="light-text text-center no-underline">
					{m.account_following()}
					<h2>
						{data.followingCount}
					</h2>
				</a>
				<RTV amount={data.rtv} symbol={data.currencySymbol} profile />
			</div>
			{#if data.username !== user.username}
				<div class="col-span-2 flex flex-wrap items-center justify-between gap-2 lg:col-span-1 lg:justify-end">
					<Interactions {data} />
					{#if !data.moderated}
						<a href="/trades?with={encodeURIComponent(data.username)}" class="btn btn-secondary">
							<fa fa-right-left class="pr-2"></fa>{m.trade_profile()}
						</a>
					{/if}
					<EllipsisMenu>
						<ul class="p-2 rounded-3">
							<ReportButton
								user={data.username}
								url="/user/{data.username}" />
						</ul>
					</EllipsisMenu>
				</div>
			{/if}
		</div>
	</div>
	<div class="sm:grid grid-cols-2 gap-4">
		<div>
			{#if data.description}
				<div class="pt-6">
					<div class="flex justify-between">
						<h2>{m.studio_description()}</h2>
						{#if data.username === user.username}
							<a
								href="/settings"
								class="btn light-text text-lg p-0 px-2"
								aria-label={m.account_edit_description()}>
								<fa fa-pencil></fa>
							</a>
						{/if}
					</div>
					<p class="pl-2 pt-4 whitespace-pre-line">
						{data.description}
					</p>
				</div>
			{:else if data.username === user.username}
				<p class="pt-6 text-center">
					{addDescription[0]}<a href="/settings">{addDescription[1]}</a>{addDescription[2]}
				</p>
			{/if}
			<div class="pt-6">
				<h2>{m.account_avatar()}</h2>
				<div class="card bg-darker p-4">
					<img
						class={[
							"transition-opacity duration-300",
							{ "opacity-50": rerenderFormFor.pending > 0 }
						]}
						src={rerenderFormFor.result?.avatarBody ||
							`/api/avatar/${data.username}-body`}
						alt={data.username} />
					{#if user?.permissionLevel >= 5}
						<form
							{...rerenderFormFor}
							in:fade
							class="absolute text-right end-0 pr-4">
							<button class="btn btn-sm btn-tertiary">
								<fa fa-arrows-rotate></fa>
								{m.place_thumbnail_rerender_button()}
							</button>
							<FormIssues formData={rerenderFormFor} class="pt-2" />
						</form>
					{/if}
				</div>
			</div>
		</div>
		<div>
			<div class="pt-6">
				<h2>{m.account_creations()}</h2>
				{#if data.places.length > 0}
					<Accordion id="creations" class="flex flex-col gap-2">
						{#each data.places as place, id}
							<AccordionItem id={String(id)} title={place.name}>
								<ProfilePlace {place} />
							</AccordionItem>
						{/each}
					</Accordion>
				{:else}
					<h3 class="text-center pt-6">{m.account_no_creations()}</h3>
				{/if}
			</div>
		</div>
		{#if data.groupsOwned.length > 0}
			{@render groupList(m.account_groups_owned(), data.groupsOwned)}
		{/if}
		{#if data.groups.length > 0}
			{@render groupList(m.account_groups_in(), data.groups)}
		{/if}
		<div class="col-span-2">
			{#if latestComments.length > 0}
				<h2 class="pt-6">{m.account_latest_comments()}</h2>
				<div class="grid md:grid-cols-2 gap-4">
					{#each latestComments as comment, num}
						<div
							in:fade={{
								num,
								total: latestComments.length,
								max: 9
							}}
							class="card bg-darker p-3 h-full">
							<div class="flex pb-2 justify-between">
								<User
									user={data}
									size="2rem"
									full
									image
									{strikeThrough}
									bg="accent" />
								<span class="italic">
									<Time date={comment.created} />
								</span>
							</div>
							<p class="text-start mb-0">
								{comment.content}
							</p>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	</div>
	<section class="pt-6">
		<h2 class="pb-4">{m.profile_inventory_heading({ username: data.username })}</h2>
		<Inventory
			url={data.url}
			symbol={data.currencySymbol}
			username={data.username === user.username ? undefined : data.username} />
	</section>
</div>
