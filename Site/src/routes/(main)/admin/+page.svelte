<script lang="ts">
	import { untrack } from "svelte"
	import AdminLink from "#components/AdminLink.svelte"
	import Head from "#components/Head.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import permissionLevels from "#lib/permissionLevels.ts"
	import { tabLabel } from "#lib/tabLabel.ts"

	const { data } = $props()

	let { user, totalmem, freemem, online, assets } = $derived(data)

	let perms = $derived(permissionLevels(user.permissionLevel))

	// The level is styled markup, so the sentence is split around where the message places it
	let [levelBefore, levelAfter] = $derived(m.admin_permission_level({ level: "\0" }).split("\0"))

	const twoDecimals = Object.freeze({
		maximumFractionDigits: 2,
		minimumFractionDigits: 2,
		useGrouping: false,
	})

	interface PanelLink {
		icon: string
		level: number
		name: string
		slug: string
	}

	interface PanelCategory {
		icon: string
		links: PanelLink[]
		name: string
	}

	// Each link is shown only when the user meets the level its target page authorises with
	const panelCategories: PanelCategory[] = [
		{
			icon: "fa-diamond-half-stroke",
			links: [
				{ icon: "fa-bullhorn", level: 5, name: m.admin_banners(), slug: "banners" },
				{ icon: "fa-user", level: 5, name: m.admin_accounts(), slug: "accounts" },
				{ icon: "fa-book", level: 5, name: m.admin_audit_logs(), slug: "audit" },
				{ icon: "fa-key", level: 5, name: m.admin_regkeys(), slug: "regkeys" },
				{ icon: "fa-server", level: 5, name: m.admin_gameservers(), slug: "gameservers" },
				{ icon: "fa-flag", level: 5, name: m.admin_fflags(), slug: "fflags" }
			],
			name: "Administration"
		},
		{
			icon: "fa-stamp",
			links: [
				{ icon: "fa-user-slash", level: 4, name: m.admin_user_moderation(), slug: "moderation" },
				{ icon: "fa-flag", level: 5, name: m.admin_abuse_reports(), slug: "reports" },
				{ icon: "fa-file-circle-check", level: 3, name: m.admin_asset_approval(), slug: "asset" },
				{ icon: "fa-file-image", level: 3, name: m.admin_render_queue(), slug: "renderqueue" }
			],
			name: "Moderation"
		},
		{
			icon: "fa-basket-shopping",
			links: [
				{ icon: "fa-file-circle-plus", level: 3, name: m.admin_asset_creation(), slug: "create" }
			],
			name: "Catalog"
		},
		{
			icon: "fa-coins",
			links: [
				{ icon: "fa-money-bill-transfer", level: 5, name: m.admin_transactions(), slug: "transactions" }
			],
			name: "Economy"
		}
	]

	const visibleCategories = panelCategories
		.map(({ icon, links, name }) => ({
			icon,
			links: links.filter(link => user.permissionLevel >= link.level),
			name
		}))
		.filter(category => category.links.length > 0)

	let tabData = $state(
		untrack(() =>
			TabData(
				data.url,
				[...visibleCategories.map(category => category.name), "Statistics"],
				[...visibleCategories.map(category => category.icon), "fa-chart-mixed"]
			)
		)
	)

	let mbUsed = $derived((totalmem - freemem) / 1e3 ** 2)
	// they done let gbs in the door
	let gbUsed = $derived(mbUsed / 1e3)
	let gbTotal = $derived(totalmem / 1e3 ** 3)
</script>

<!-- The part of the message inside its b tags is shown in bold -->
{#snippet emphasised(message: string, boldClass?: string)}
	{const [before, bold, after] = $derived(message.split(/<\/?b>/))}
	{before}<b class={boldClass}>{bold}</b>{after}
{/snippet}

{#snippet assetCount(icon: string, message: string)}
	<div>
		<fa class="{icon} pr-2"></fa>
		{@render emphasised(message)}
	</div>
{/snippet}

<Head name={data.siteName} title={m.nav_admin()} />

<div class="ctnr">
	<h1>{m.admin_panel()}</h1>
	<h2 class="text-xl pb-4">
		{levelBefore}<span style="color: {perms[0]}">
			<fa class="{perms[1]} px-1"></fa>
			{perms[2]}
		</span>{levelAfter}
	</h2>
	<hr />
</div>

<SidebarShell bind:tabData labelForTab={tabLabel}>
	{#each visibleCategories as category}
		<Tab bind:tabData class="grid grid-cols-2 lg:grid-cols-4 gap-4">
			{#each category.links as link, num}
				<AdminLink
					href="/admin/{link.slug}"
					iconClass={link.icon}
					{num}
					total={category.links.length}
					name={link.name} />
			{/each}
		</Tab>
	{/each}

	<Tab bind:tabData>
		<div class="grid lg:grid-cols-[7fr_5fr] gap-4">
			<div class="flex flex-col gap-4">
				<div class="card bg-a p-4">
					<h3>
						<fa fa-memory></fa>
						{m.admin_memory_total({
							total: formatNumber(gbTotal, twoDecimals),
							used: formatNumber(gbUsed, twoDecimals),
						})}
					</h3>
					<span class="pb-2">
						{m.admin_memory_used({ amount: Math.round(mbUsed) })}
					</span>
					<div class="flex rounded-2 bg-darker h-4">
						<div
							class="bg-emerald-600 rounded-2"
							role="progressbar"
							aria-valuenow={totalmem - freemem}
							aria-valuemin={0}
							aria-valuemax={totalmem}
							style="width: {((totalmem - freemem) / totalmem) *
								100}%;">
						</div>
					</div>
				</div>
			</div>
			<div class="flex flex-col gap-4">
				<div class="card bg-a p-4">
					<h3>
						<fa fa-user class="pr-2"></fa>
						{m.search_cat_users()}
					</h3>
					<span>
						{@render emphasised(
							online === 1
								? m.admin_online_one({ count: online })
								: m.admin_online_many({ count: online }),
							"accent-text"
						)}
					</span>
				</div>
				<div class="card bg-a p-4">
					<h3>
						<fa fa-file class="pr-2"></fa>
						{m.admin_assets()}
					</h3>
					{@render assetCount("fa-file-circle-minus text-yellow-500", assets.pending === 1 ? m.admin_assets_pending_one({ count: assets.pending }) : m.admin_assets_pending_many({ count: assets.pending }))}
					{@render assetCount("fa-file-circle-check text-emerald-600", assets.approved === 1 ? m.admin_assets_approved_one({ count: assets.approved }) : m.admin_assets_approved_many({ count: assets.approved }))}
					{@render assetCount("fa-file-circle-xmark text-red-500", assets.denied === 1 ? m.admin_assets_denied_one({ count: assets.denied }) : m.admin_assets_denied_many({ count: assets.denied }))}
					{@render assetCount("fa-folder-closed text-cyan-500", assets.total === 1 ? m.admin_assets_total_one({ count: assets.total }) : m.admin_assets_total_many({ count: assets.total }))}
				</div>
			</div>
		</div>
	</Tab>
</SidebarShell>

<style>
	h2 {
		border-color: var(--accent3) !important;
	}

	.card {
		border: 1px solid var(--accent2);
	}
</style>
