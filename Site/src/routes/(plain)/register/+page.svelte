<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import LoginShell from "../LoginShell.svelte"
	import Waves from "../Waves.svelte"
	import { initialAccount, register } from "./register.remote"

	const { data } = $props()

	// A failed submit keeps what was typed, but clears the passwords on purpose. A successful one redirects, so it needs no reset.
	register.enhance(async ({ fields, submit }) => {
		if (await submit()) return
		fields._password.set("")
		fields._cpassword.set("")
	})
	initialAccount.enhance(async ({ fields, submit }) => {
		if (await submit()) return
		fields._password.set("")
		fields._cpassword.set("")
	})

	const descriptions: [string, string][] = $derived.by(() => {
		const entries: [string, string][] = [
			[
				m.register_unique_username_title(),
				m.register_unique_username_desc()
			],
			[
				m.register_secure_password_title(),
				m.register_secure_password_desc()
			]
		]
		if (data.emailsEnabled)
			entries.splice(1, 0, [
				m.register_valid_email_title(),
				m.register_valid_email_desc({ siteName: data.siteName })
			])
		return entries
	})
</script>

<Head
	name={data.siteName}
	title={m.register_title()}
	description={m.register_description({ siteName: data.siteName })} />

<Waves />

<LoginShell name={data.siteName} tagline={data.tagline} {descriptions}>
	{#if data.users}
		<h2>{m.register_create_free()}</h2>
		<p>
			{m.register_have_account()}
			<a href="/login" class="no-underline">{m.nav_login()}</a>
		</p>

		<Form formData={register} class="pt-6" submit="<fa fa-user-plus></fa> {m.nav_register()}">
			<Input
				formData={register}
				column
				autocomplete="username"
				name="username"
				label={m.login_username()}
				placeholder={m.register_username_placeholder()} />
			{#if data.emailsEnabled}
				<Input
					formData={register}
					column
					autocomplete="email"
					name="email"
					label={m.register_email()}
					type="email"
					placeholder="{data.siteName}@{data.domain}" />
			{/if}
			<Input
				formData={register}
				column
				autocomplete="new-password"
				name="_password"
				label={m.login_password()}
				type="password"
				placeholder={"•".repeat(18)} />
			<Input
				formData={register}
				column
				autocomplete="new-password"
				name="_cpassword"
				label={m.register_confirm_password()}
				type="password"
				placeholder={"•".repeat(18)} />
			{#if data.regKeysEnabled}
				<Input
					formData={register}
					column
					name="regkey"
					label={m.register_regkey()}
					placeholder="{data.prefix}r3g157r4ti0nk3yh3re1" />
			{/if}
		</Form>
	{:else}
		<h2>{m.register_initial_heading()}</h2>

		<p class="pt-2">{m.register_initial_p1()}</p>
		<p>{m.register_initial_p2()}</p>
		<p>{m.register_initial_p3()}</p>

		<Form
			formData={initialAccount}
			class="pt-6"
			submit="<fa fa-user-plus></fa> {m.register_initial_submit()}">
			<Input
				formData={initialAccount}
				column
				name="username"
				label={m.login_username()}
				placeholder={m.register_username_placeholder()} />
			<Input
				formData={initialAccount}
				column
				name="_password"
				label={m.login_password()}
				type="password"
				placeholder={"•".repeat(18)} />
			<Input
				formData={initialAccount}
				column
				name="_cpassword"
				label={m.register_confirm_password()}
				type="password"
				placeholder={"•".repeat(18)} />
		</Form>
		<p>{m.register_initial_after()}</p>
	{/if}
</LoginShell>
