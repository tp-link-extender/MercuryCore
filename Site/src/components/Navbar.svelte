<script lang="ts">
	import { slide } from "svelte/transition"
	import Dropdown from "#components/Dropdown.svelte"
	import LocaleSwitcher from "#components/LocaleSwitcher.svelte"
	import NavbarBalance from "#components/NavbarBalance.svelte"
	import NotificationBadge from "#components/NotificationBadge.svelte"
	import Search from "#components/Search.svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { locales } from "#lib/paraglide/runtime.js"
	import { logoutForm } from "#lib/session.remote.ts"

	const {
		data,
		hideNavigation = false
	}: {
		data: import("../routes/$types").LayoutData
		hideNavigation?: boolean
	} = $props()

	let { user } = $derived(data)
	const unreadNotificationCount = $derived(data.unreadNotificationCount)
	const notificationsLabel = $derived(
		unreadNotificationCount
			? m.nav_notifications_unread({ count: unreadNotificationCount })
			: m.nav_notifications()
	)
	type NavEntry = [title: string, href: string, icon: string]
	type UserNavEntry = [icon: string, title: string, href: string]

	const nav1 = $derived.by((): NavEntry[] => {
		const nav: NavEntry[] = [
			[m.nav_games(), "/games", "fa-mountain-sun"],
			[m.nav_catalog(), "/catalog", "fa-book-open-cover"],
			[m.nav_create(), "/develop", "fa-plus"]
		]
		if (data.pages.includes("Forum"))
			nav.push([m.nav_forum(), "/forum", "fa-messages"])
		if (data.pages.includes("Groups"))
			nav.push([m.nav_groups(), "/groups", "fa-people-group"])
		return nav
	})

	const usernav = $derived.by((): UserNavEntry[] => {
		const nav: UserNavEntry[] = [
			["fa-money-bill-transfer", m.nav_economy(), "/economy"],
			["fa-user-group", m.nav_friends(), "/friends"],
			["fa-box-open-full", m.nav_inventory(), "/inventory"],
			["fa-user-pen", m.nav_character(), "/character"],
			["fa-gears", m.nav_settings(), "/settings"]
		]
		if (user && user.permissionLevel >= 3)
			nav.unshift(["fa-diamond-half-stroke", m.nav_admin(), "/admin"])
		return nav
	})
</script>

{#snippet notificationBell(iconClass = "")}
	<span class="notification-icon" aria-hidden="true">
		<fa class={["fa-bell", iconClass]}></fa>
		<NotificationBadge count={unreadNotificationCount} class="notification-icon-badge" />
	</span>
{/snippet}

<nav class="py-0 justify-start z-11" hidden={hideNavigation}>
	<div
		class="bg-a pt-1 px-2 sm:px-4 flex items-center w-full lg:pb-2px h-13.5">
		<a class="light-text text-xl no-underline <sm:hidden fw-500" href="/">
			{data.siteName}
		</a>
		<a class="light-text text-xl no-underline sm:hidden" href="/">
			<img
				src="/assets/icon"
				alt={m.nav_logo_alt({ siteName: data.siteName })}
				class=" size-8" />
		</a>
		{#if user}
			<div class="<lg:hidden pl-6 pr-2 flex flex-row pl-3">
				{#each nav1 as [title, href]}
					<a class="btn light-text border-0" {href}>
						{title}
					</a>
				{/each}
			</div>
			<Search pages={data.pages} />
			<div class="flex items-center gap-3 sm:gap-6">
				{#if !hideNavigation}
					<NavbarBalance
						symbol={data.currencySymbol}
						amount={data.userBalance}
						nextStipendAt={data.nextStipendAt} />
				{/if}
				<a
					href="/notifications"
					aria-label={notificationsLabel}
					data-sveltekit-preload-data="off"
					class="tooltip <lg:hidden font-bold light-text">
					{@render notificationBell()}
					<span class="tooltip-content" aria-hidden="true">
						<NotificationBadge count={unreadNotificationCount} />
						{m.nav_notifications()}
					</span>
				</a>
				<Dropdown>
					{#snippet trigger()}
						<User
							{user}
							class="<sm:hidden"
							thin
							bg="background"
							size="2.4rem"
							full />
						<User
							{user}
							class="sm:hidden"
							thin
							bg="background"
							size="2.4rem" />
					{/snippet}
						<ul class="p-2 rounded-3">
							{#each usernav as [icon, title, href]}
								<li class="rounded-2">
									<a class="btn light-text pl-4 pr-0" {href}
										aria-label={href === "/friends" && data.friendRequestCount > 0
											? m.nav_friends_pending({ count: data.friendRequestCount })
											: undefined}>
										<fa class="{icon} pr-2"></fa>
										<span class="inline-flex items-center gap-2">
											{title}
											{#if href === "/friends"}
												<NotificationBadge count={data.friendRequestCount} />
											{/if}
										</span>
									</a>
								</li>
							{/each}
							{#if locales.length > 1}
								<li class="rounded-2 px-2 py-1">
									<LocaleSwitcher user class="bg-transparent light-text border-0" />
								</li>
							{/if}
							<li class="rounded-2">
								<form {...logoutForm}>
									<button class="btn text-red-500 pl-4 pr-0">
										<fa
											fa-arrow-right-from-bracket
											class="pr-2">
										</fa>
										<b>{m.nav_logout()}</b>
									</button>
								</form>
							</li>
						</ul>
				</Dropdown>
			</div>
		{:else}
			<div class="flex w-full gap-4 justify-end items-center py-1">
				<LocaleSwitcher class="bg-transparent light-text border-0" />
				<a href="/login" class="btn btn-secondary py-2">{m.nav_login()}</a>
				<a href="/register" class="btn btn-primary py-2">{m.nav_register()}</a>
			</div>
		{/if}
	</div>
</nav>

{#if data.banners && user}
	{#each data.banners as banner (banner.id)}
		<div
			transition:slide
			class="py-1 text-center"
			role="alert"
			style="background: {banner.bgColour}">
			<p class="p-0 {banner.textLight ? 'text-white' : 'text-black'}">
				{banner.body}
			</p>
		</div>
	{/each}
{/if}

{#if user && !hideNavigation}
	<nav
		id="bottomnav"
		class="lg:hidden fixed bottom-0 bg-darker w-full pb-2 z-11">
		<div class="flex justify-evenly mx-auto w-full sm:w-1/2">
			{#each [...nav1, [m.nav_notifications(), "/notifications", "fa-bell"]] as [title, href, icon]}
				{const isNotifications = $derived(href === "/notifications")}
				<a
					{href}
					aria-label={isNotifications ? notificationsLabel : undefined}
					data-sveltekit-preload-data={isNotifications ? "off" : undefined}
					class="btn light-text border-0 flex flex-col items-center text-0.9rem px-0.2rem sm:(text-base px-2)">
					{#if isNotifications}
						{@render notificationBell("pb-1 text-1.2rem sm:text-1.5rem")}
					{:else}
						<fa class="{icon} pb-1 text-1.2rem sm:text-1.5rem"></fa>
					{/if}
					{title}
				</a>
			{/each}
		</div>
	</nav>
{/if}

<style>
	.notification-icon {
		position: relative;
		display: inline-flex;
	}

	.notification-icon > :global(.notification-icon-badge) {
		position: absolute;
		top: 0;
		left: 0;
		transform: translate(-50%, -40%);
		pointer-events: none;
	}

	:global(body:has(#bottomnav)) {
		--bottom-nav-height: 4rem;

		@media (min-width: 640px) {
			--bottom-nav-height: 4.5rem;
		}

		@media (min-width: 1024px) {
			--bottom-nav-height: 0px;
		}
	}

	#bottomnav {
		height: var(--bottom-nav-height);
		border-top: 1px solid var(--accent);
		box-shadow: 0 0 1rem 0.2rem #000;
	}
</style>
