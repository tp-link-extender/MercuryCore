<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import { formData } from "./create.remote"

	const { data } = $props()
</script>

<Head name={data.siteName} title="Create a post in {data.categoryName}" />

<div class="ctnr">
	<h1>Create a post in {data.categoryName}</h1>
	<a href="/forum/{encodeURIComponent(data.categoryName)}" class="no-underline accent-text">
		<fa fa-caret-left></fa>
		Back to forum
	</a>
</div>

<div class="ctnr pt-12 light-text">
	<Form {formData} submit="<fa fa-paper-plane-top></fa> Post">
		<!-- <Input
			{formData}
			name="title"
			label="Post title"
			placeholder="Make sure to make it accurate" /> -->
		<Textarea
			{formData}
			rows={3}
			name="content"
			label="Post content"
			placeholder="Up to 3000 characters" />
	</Form>
</div>
