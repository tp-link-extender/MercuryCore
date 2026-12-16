<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Head from "#components/Head.svelte"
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
				"Unique username",
				"Make sure it is appropriate and between 3-21 characters. Letters A-Z, numbers 0-9, and underscores are allowed."
			],
			[
				"Secure password",
				"Make sure your password is at least 16 characters long and may need a mix of letters, numbers, and symbols to defend against hackers."
			]
		]
		if (data.emailsEnabled)
			entries.splice(1, 0, [
				"Valid email",
				`${data.siteName} requires a valid email so you can be contacted by administrators for critical account issues.`
			])
		return entries
	})
</script>

<Head
	name={data.siteName}
	title="Register"
	description="Create a {data.siteName} account." />

<Waves />

<LoginShell name={data.siteName} tagline={data.tagline} {descriptions}>
	{#if data.users}
		<h2>Create a free account</h2>
		<p>
			Already have an account?
			<a href="/login" class="no-underline">Log in</a>
		</p>

		<Form formData={register} class="pt-6" submit="Register">
			<Input
				formData={register}
				column
				autocomplete="username"
				name="username"
				label="Username"
				placeholder="3-21 characters" />
			{#if data.emailsEnabled}
				<Input
					formData={register}
					column
					autocomplete="email"
					name="email"
					label="Email address"
					type="email"
					placeholder="{data.siteName}@{data.domain}" />
			{/if}
			<Input
				formData={register}
				column
				autocomplete="new-password"
				name="_password"
				label="Password"
				type="password"
				placeholder={"•".repeat(18)} />
			<Input
				formData={register}
				column
				autocomplete="new-password"
				name="_cpassword"
				label="Confirm password"
				type="password"
				placeholder={"•".repeat(18)} />
			{#if data.regKeysEnabled}
				<Input
					formData={register}
					column
					name="regkey"
					label="Registration key"
					placeholder="{data.prefix}r3g157r4ti0nk3yh3re1" />
			{/if}
		</Form>
	{:else}
		<h2>Create the initial account</h2>

		<p class="pt-2">
			This will be the first user account on this Mercury Core instance!
		</p>
		<p>
			It will automatically have the highest permission level. It will not
			have any other special properties like infinite currency or
			whatever.
		</p>
		<p>
			Pick the username and password carefully, and good luck on your
			journey with Mercury Core!
		</p>

		<Form formData={initialAccount} class="pt-6" submit="Let's begin!">
			<Input
				formData={initialAccount}
				column
				name="username"
				label="Username"
				placeholder="3-21 characters" />
			<Input
				formData={initialAccount}
				column
				name="_password"
				label="Password"
				type="password"
				placeholder={"•".repeat(18)} />
			<Input
				formData={initialAccount}
				column
				name="_cpassword"
				label="Confirm Password"
				type="password"
				placeholder={"•".repeat(18)} />
		</Form>
		<p>
			If you want to create more users, head to the Admin panel after
			logging in to create some registration keys, then come back to this
			page.
		</p>
	{/if}
</LoginShell>
