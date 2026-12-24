<script lang="ts">
	import { untrack } from "svelte"
	import Head from "#components/Head.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import TabNav from "#components/TabNav.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import Account from "./Account.svelte"
	import Profile from "./Profile.svelte"
	import Security from "./Security.svelte"
	import Styling from "./Styling.svelte"

	const { data } = $props()

	let { user } = $derived(data)

	const tabLabels: { [_: string]: () => string } = Object.freeze({
		Account: m.account_tab_account,
		Profile: m.account_tab_profile,
		Security: m.account_tab_security,
		Styling: m.account_tab_styling
	})

	let tabData = $state(
		untrack(() =>
			TabData(
				data.url,
				["Profile", "Account", "Security", "Styling"],
				["fa-id-card", "fa-user", "fa-lock", "fa-paint-brush"]
			)
		)
	)
</script>

<Head name={data.siteName} title={m.nav_settings()} />

<div class="ctnr light-text">
	<div class="pb-4">
		<h1>{m.account_user_settings()}</h1>
		<a href="/user/{user.username}" class="no-underline">
			<fa fa-caret-left></fa>
			{m.account_view_profile()}
		</a>
	</div>

	<TabNav bind:tabData labelForTab={tab => tabLabels[tab]()} />
	<Tab bind:tabData>
		<h2 class="text-xl">{m.account_user_profile()}</h2>
		<p class="grey-text pb-6">{m.account_user_profile_help()}</p>
		<Profile {data} />
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">{m.account_user_information()}</h2>
		<p class="grey-text pb-6">{m.account_user_information_help()}</p>
		<Account {data} />
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl">{m.account_security_heading()}</h2>
		<p class="grey-text pb-6">
			{m.account_security_help()}
		</p>
		<Security {data} />
	</Tab>

	<Tab bind:tabData>
		<h2 class="text-xl pb-6">{m.account_tab_styling()}</h2>
		<Styling {data} />
	</Tab>
</div>
