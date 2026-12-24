<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { formData } from "./create.remote.js"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.social_create_group_title()} />

<h1 class="ctnr">{m.social_create_group_title()}</h1>

<Form
	{formData}
	nopad
	class="ctnr pt-12 light-text"
	submit="<fa fa-plus></fa> {m.social_create_group_submit({
		price: `${data.currencySymbol}${data.price}`,
	})}">
	<Input
		{formData}
		name="name"
		label={m.social_group_name()}
		placeholder={m.social_group_name_placeholder()} />
</Form>
