<script lang="ts">
	import BackLink from "#components/BackLink.svelte"
	import Form from "#components/forms/Form.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { formData } from "./create.remote"

	const { data } = $props()
</script>

<Head name={data.siteName} title={m.social_create_post_in({ name: data.categoryName })} />

<div class="ctnr flex flex-col gap-2">
	<BackLink href="/forum/{encodeURIComponent(data.categoryName)}" label={m.social_back_to_forum()} />
	<h1>{m.social_create_post_in({ name: data.categoryName })}</h1>
</div>

<div class="ctnr pt-12 light-text">
	<Form {formData} submit="<fa fa-paper-plane-top></fa> {m.social_post_submit()}">
		<!-- <Input
			{formData}
			name="title"
			label="Post title"
			placeholder="Make sure to make it accurate" /> -->
		<Textarea
			{formData}
			rows={3}
			name="content"
			label={m.social_post_content()}
			placeholder={m.develop_asset_description_placeholder({
				maxLength: 3000,
			})} />
	</Form>
</div>
