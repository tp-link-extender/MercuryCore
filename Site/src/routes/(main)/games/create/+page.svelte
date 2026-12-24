<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import clientVersions from "./clientVersions"
	import { formData } from "./create.remote"

	const { data } = $props()
</script>

<Head name={data.siteName} title="Create a place" />

<h1 class="ctnr max-w-200">Create a place</h1>

{#if data.creationIssue}
	<p role="alert" class="ctnr pt-12 max-w-200 text-red-500">{data.creationIssue}</p>
{:else}
	<Form {formData} nopad class="ctnr pt-12 max-w-200 light-text" submit="Create">
		<Input
			{formData}
			name="name"
			label="Place name"
			placeholder="Make sure to make it accurate" />
		<Textarea
			{formData}
			name="description"
			label="Description"
			placeholder="Up to 1,000 characters" />
		<Input
			{formData}
			type="number"
			name="maxPlayers"
			label="Player limit"
			placeholder="1-100 players" />
		<Select
			{formData}
			options={clientVersions}
			name="clientVersion"
			label="Client version " />
		<Input
			{formData}
			type="checkbox"
			name="privateServer"
			label="Private server" />
	</Form>
{/if}
