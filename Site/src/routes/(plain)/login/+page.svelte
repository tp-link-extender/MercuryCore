<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import LoginShell from "../LoginShell.svelte"
	import Waves from "../Waves.svelte"
	import { formData } from "./login.remote.js"

	const { data } = $props()

	// A failed submit keeps the username, but clears the password on purpose. A successful one redirects, so it needs no reset.
	formData.enhance(async ({ fields, submit }) => {
		if (!(await submit())) fields._password.set("")
	})
</script>

<Head
	name={data.siteName}
	title={m.login_title()}
	description={m.login_description({ siteName: data.siteName })} />

<Waves reverse />

<LoginShell
	name={data.siteName}
	tagline={data.tagline}
	descriptions={data.descriptions}
	pad>
	{#if data.users}
		<h2>{m.login_heading()}</h2>
		<p>
			{m.login_no_account()}
			<a href="/register" class="no-underline">{m.nav_register()}</a>
		</p>

		<Form {formData} class="pt-6" submit="<fa fa-right-to-bracket></fa> {m.nav_login()}">
			<Input
				{formData}
				column
				autocomplete="username"
				name="username"
				label={m.login_username()}
				placeholder={m.login_username()} />
			<Input
				{formData}
				column
				autocomplete="current-password"
				name="_password"
				label={m.login_password()}
				type="password"
				placeholder={"•".repeat(18)} />

			<p>
				{m.login_recover_prompt()}
				<a href="/recover" class="no-underline">{m.login_recover_link()}</a>
			</p>
		</Form>
	{:else}
		<h2>{m.login_no_users_heading()}</h2>
		<p class="pt-4">{m.login_no_users_p1()}</p>
		<p class="pt-2">
			{m.login_no_users_p2_before()}
			<a href="/register" class="no-underline">{m.nav_register()}</a>
			{m.login_no_users_p2_after()}
		</p>
	{/if}
</LoginShell>
