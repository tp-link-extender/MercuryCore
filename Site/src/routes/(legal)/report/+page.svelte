<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import Head from "#components/Head.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { reportCategoryLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { formData } from "./report.remote.js"
	import reports from "./reports"

	const { data } = $props()

	const isPlace = $derived(data.url.startsWith("/place/"))
</script>

<Head
	name={data.siteName}
	title={isPlace
		? m.public_report_title_place()
		: m.public_report_title_user({ username: data.reportee })} />

<h1 class="ctnr">{m.public_report_heading()}</h1>

<div class="ctnr pt-12 light-text">
	<h2 class="text-xl pb-6">
		{isPlace
			? m.public_report_intro_place()
			: m.public_report_intro_user({ username: data.reportee })}
	</h2>

	<Form {formData} submit="<fa fa-flag></fa> {m.common_submit()}">
		<Select
			{formData}
			options={reports}
			labelFor={reportCategoryLabel}
			name="category"
			label={m.public_report_category()} />
		<Textarea
			{formData}
			name="note"
			label={m.public_report_note()}
			placeholder={m.develop_asset_description_placeholder({
				maxLength: formatNumber(1000)
			})}
			rows={5} />
	</Form>
</div>
