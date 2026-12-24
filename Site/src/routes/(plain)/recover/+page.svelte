<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import LoginShell from "../LoginShell.svelte"
	import Waves from "../Waves.svelte"
	import { formData } from "./recover.remote.js"

	const { data } = $props()

	const descriptions: [string, string][] = [
		[m.recover_desc_title(), m.recover_desc_text()]
	]
</script>

<Head
	name={data.siteName}
	title={m.recover_title()}
	description={m.recover_description({ siteName: data.siteName })} />

<Waves reverse />

<LoginShell name={data.siteName} tagline={data.tagline} {descriptions} pad>
	<h2>{m.recover_heading()}</h2>
	<p>
		{m.login_no_account()}
		<a href="/register" class="no-underline">{m.nav_register()}</a>
	</p>

	<Form {formData} class="pt-6" submit="<fa fa-envelope></fa> {m.recover_submit()}">
		<Input
			{formData}
			column
			autocomplete="email"
			name="email"
			label={m.register_email()}
			placeholder="{data.siteName}@{data.domain}" />
	</Form>
</LoginShell>
