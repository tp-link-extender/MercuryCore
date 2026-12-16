<script lang="ts">
	import { tick } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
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

<h3 class="text-base pb-4 pt-2">Change password</h3>

<Form formData={passwordForm} submit="<fa fa-key></fa> Change password">
	<div class="hidden">
		<!-- for accessibility, allows password managers to better autofill etc -->
		<Input
			formData={passwordForm}
			name="username"
			label="Username"
			type="text"
			autocomplete="username" />
	</div>
	<Input
		formData={passwordForm}
		name="_cpassword"
		label="Current password"
		type="password"
		placeholder={"•".repeat(18)}
		autocomplete="current-password" />
	<Input
		formData={passwordForm}
		name="_npassword"
		label="New password"
		type="password"
		autocomplete="new-password"
		placeholder={"•".repeat(23)}
		help="Make sure your password is unique." />
	<Input
		formData={passwordForm}
		name="_cnpassword"
		label="Confirm new password"
		type="password"
		placeholder={"•".repeat(23)}
		autocomplete="new-password" />
</Form>

<h3 class="text-base pt-6">Sessions</h3>

<p class="grey-text pb-6">
	Invalidate all of your account sessions. <span class="text-red-500">
		This logs you out of {data.siteName} on all browsers and devices.
	</span>
	Use in the event of a security breach.
</p>

<Form
	formData={sessionForm}
	submit="<fa fa-explosion></fa> Invalidate all sessions">
	<div class="hidden">
		<!-- for accessibility, allows password managers to better autofill etc -->
		<Input
			formData={sessionForm}
			name="username"
			label="Username"
			type="text"
			autocomplete="username" />
	</div>
	<Input
		formData={sessionForm}
		name="_password"
		label="Password"
		type="password"
		placeholder={"•".repeat(18)}
		autocomplete="current-password" />
</Form>
