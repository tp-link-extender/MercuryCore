<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import LoginShell from "../../LoginShell.svelte"
	import Waves from "../../Waves.svelte"
	import { formData } from "./reset.remote.js"

	const { data } = $props()

	const descriptions: [string, string][] = [
		[m.recover_reset_desc_title(), m.recover_reset_desc_text()],
		[m.recover_reset_link_title(), m.recover_reset_link_text()]
	]
</script>

<Head
	name={data.siteName}
	title={m.recover_title()}
	description={m.recover_description({ siteName: data.siteName })} />

<Waves reverse />

<LoginShell name={data.siteName} tagline={data.tagline} {descriptions} pad>
	{#if data.valid}
		<h2>{m.recover_reset_heading()}</h2>
		<p>
			{m.recover_reset_link_title()}
			<a href="/recover" class="no-underline">
				{m.recover_reset_request_new()}
			</a>
		</p>

		<Form {formData} class="pt-6" submit="<fa fa-key></fa> {m.recover_reset_submit()}">
			<input {...formData.fields.token.as("hidden", data.token)} />
			<Input
				{formData}
				column
				name="_npassword"
				label={m.recover_reset_new_password()}
				type="password"
				autocomplete="new-password"
				placeholder={"•".repeat(23)}
				help={m.recover_reset_help()} />
			<Input
				{formData}
				column
				name="_cnpassword"
				label={m.recover_reset_confirm_password()}
				type="password"
				placeholder={"•".repeat(23)}
				autocomplete="new-password" />
		</Form>
	{:else}
		<h2>{m.recover_reset_invalid_heading()}</h2>
		<p class="pt-4">{m.recover_reset_invalid_text()}</p>
		<p>
			<a href="/recover" class="no-underline">
				{m.recover_reset_request_link()}
			</a>
		</p>
	{/if}
</LoginShell>
