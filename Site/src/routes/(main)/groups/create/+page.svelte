<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import { formData } from "./create.remote.js"

	const { data } = $props()
</script>

<Head name={data.siteName} title="Create a group" />

<h1 class="ctnr max-w-200">Create a group</h1>

<Form
	{formData}
	nopad
	class="ctnr pt-12 max-w-200 light-text"
	submit="Create ({data.currencySymbol}{data.price})">
	<Input
		{formData}
		name="name"
		label="Group name"
		placeholder="This cannot be changed. Choose wisely." />
</Form>
