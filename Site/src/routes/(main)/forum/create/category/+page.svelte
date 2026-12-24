<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { formData } from "./category.remote"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.social_create_category_title()} />

<h1 class="ctnr">{m.social_create_category_title()}</h1>

<div class="ctnr pt-12 light-text">
	<Form {formData} submit="<fa fa-plus></fa> {m.nav_create()}">
		<Input
			{formData}
			name="name"
			label={m.social_category_name()}
			placeholder={m.develop_asset_name_placeholder()} />
		<Input
			{formData}
			name="description"
			label={m.social_category_description()}
			placeholder={m.social_category_description_placeholder()} />
	</Form>
</div>
