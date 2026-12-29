<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import clientVersions from "./clientVersions"
	import { formData } from "./create.remote"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.place_create_title()} />

<h1 class="ctnr">{m.place_create_title()}</h1>

{#if data.creationIssue || data.price === undefined}
	<p role="alert" class="ctnr pt-12 text-red-500">{data.creationIssue ?? m.studio_price_unavailable()}</p>
{:else}
	<Form
		{formData}
		class="ctnr pt-12 light-text"
		submit="<fa fa-plus></fa> {m.place_create_submit({
			price: `${data.currencySymbol}${formatNumber(data.price)}`,
		})}">
		<input {...formData.fields.price.as("hidden", data.price.toString())} />
		<Input
			{formData}
			name="name"
			label={m.place_name_label()}
			placeholder={m.develop_asset_name_placeholder()} />
		<Textarea
			{formData}
			name="description"
			label={m.studio_description()}
			placeholder={m.develop_asset_description_placeholder({
				maxLength: formatNumber(1000),
			})} />
		<Input
			{formData}
			type="number"
			name="maxPlayers"
			label={m.studio_limit()}
			placeholder={m.place_player_limit_placeholder()} />
		<Select
			{formData}
			options={clientVersions}
			name="clientVersion"
			label="{m.place_client_version()} " />
		<Input
			{formData}
			type="checkbox"
			name="privateServer"
			label={m.place_private_server()} />
	</Form>
{/if}
