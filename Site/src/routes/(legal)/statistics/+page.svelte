<script lang="ts">
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { data } = $props()

	let [
		users,
		places,
		groups,
		assets,
		friendships,
		followerships,
		comments
	] = $derived(data.stats)
</script>

<Head name={data.siteName} title={m.footer_statistics()} />

<h1 class="ctnr">{m.footer_statistics()}</h1>

<div class="ctnr pt-8 text-xl text-white">
	<h2 class="pb-2">{m.public_statistics_total()}</h2>
	<table>
		<tbody>
			<tr>
				<td>{m.search_cat_users()}</td>
				<td>{users}</td>
			</tr>
			<tr>
				<td>{m.search_cat_places()}</td>
				<td>{places}</td>
			</tr>
			<tr>
				<td>{m.search_cat_groups()}</td>
				<td>{groups}</td>
			</tr>
			<tr>
				<td>{m.public_statistics_assets()}</td>
				<td>{assets}</td>
			</tr>
			<tr>
				<td>{m.public_statistics_friendships()}</td>
				<td>{friendships}</td>
			</tr>
			<tr>
				<td>{m.public_statistics_followerships()}</td>
				<td>{followerships}</td>
			</tr>
			<tr>
				<td>{m.public_statistics_comments()}</td>
				<td>{comments}</td>
			</tr>
		</tbody>
	</table>
	<br />
	<h2 class="pb-2">{m.public_statistics_average()}</h2>
	<table>
		<tbody>
			<tr>
				<td>{m.public_statistics_friends_per_user()}</td>
				<td>{(friendships / users).toFixed(2)}</td>
			</tr>
			<tr>
				<td>{m.public_statistics_followers_per_user()}</td>
				<td>{(followerships / users).toFixed(2)}</td>
			</tr>
		</tbody>
	</table>
</div>

<style>
	td {
		padding: 0;
		&:nth-child(2) {
			text-align: right;
			padding-left: 2rem;
		}
	}
</style>
