<script lang="ts">
	import { tick } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import { passwordForm, sessionForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	// A failed submit keeps what was typed, but clears the passwords on purpose. A successful one resets the whole form, as SvelteKit's default callback does.
	passwordForm.enhance(async ({ element, fields, submit }) => {
		if (await submit()) {
			await tick()
			if (element.isConnected) element.reset()
		} else {
			fields._cpassword.set("")
			fields._npassword.set("")
			fields._cnpassword.set("")
		}
	})
</script>

<h3 class="text-base pb-4 pt-2">{m.account_change_password()}</h3>

<Form formData={passwordForm} submit="<fa fa-key></fa> {m.account_change_password()}">
	<div class="hidden">
		<!-- for accessibility, allows password managers to better autofill etc -->
		<Input
			formData={passwordForm}
			name="username"
			label={m.login_username()}
			type="text"
			autocomplete="username" />
	</div>
	<Input
		formData={passwordForm}
		name="_cpassword"
		label={m.account_current_password()}
		type="password"
		placeholder={"•".repeat(18)}
		autocomplete="current-password" />
	<Input
		formData={passwordForm}
		name="_npassword"
		label={m.recover_reset_new_password()}
		type="password"
		autocomplete="new-password"
		placeholder={"•".repeat(23)}
		help={m.account_password_unique_help()} />
	<Input
		formData={passwordForm}
		name="_cnpassword"
		label={m.recover_reset_confirm_password()}
		type="password"
		placeholder={"•".repeat(23)}
		autocomplete="new-password" />
</Form>

<h3 class="text-base pt-6">{m.account_sessions()}</h3>

<p class="grey-text pb-6">
	{m.account_sessions_invalidate()} <span class="text-red-500">
		{m.account_sessions_logout_warning({ siteName: data.siteName })}
	</span>
	{m.account_sessions_breach()}
</p>

<Form
	formData={sessionForm}
	submit="<fa fa-explosion></fa> {m.account_sessions_invalidate_all()}">
	<div class="hidden">
		<!-- for accessibility, allows password managers to better autofill etc -->
		<Input
			formData={sessionForm}
			name="username"
			label={m.login_username()}
			type="text"
			autocomplete="username" />
	</div>
	<Input
		formData={sessionForm}
		name="_password"
		label={m.login_password()}
		type="password"
		placeholder={"•".repeat(18)}
		autocomplete="current-password" />
</Form>
