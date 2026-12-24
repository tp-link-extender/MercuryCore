<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import { formData } from "./report.remote.js"
	import reports from "./reports"

	const { data } = $props()

	const isPlace = $derived(data.url.startsWith("/place/"))
	const subject = $derived(isPlace ? "this place" : data.reportee)
</script>

<Head
	name={data.siteName}
	title={isPlace ? "Report place" : `Report ${data.reportee}`} />

<h1 class="ctnr">Report</h1>

<div class="ctnr pt-12 light-text">
	<h2 class="text-xl pb-6">
		Tell us how you think {subject} is breaking the rules.
	</h2>

	<Form {formData} submit="<fa fa-flag></fa> Submit">
		<Select
			{formData}
			options={reports}
			name="category"
			label="Report category" />
		<Textarea
			{formData}
			name="note"
			label="Further information"
			placeholder="Up to 1,000 characters"
			rows={5} />
	</Form>
</div>
