<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import LoginShell from "../../(plain)/LoginShell.svelte"

	const { name, tagline, descriptions, username, message }: {
		name: string
		tagline: string
		descriptions: [string, string][]
		username?: string
		message?: string
	} = $props()
</script>

<svelte:head>
	<title>{name} Studio</title>
</svelte:head>

<LoginShell {name} {tagline} {descriptions} embedded pad>
	{#if username}
		<h2>{m.studio_signed_in({ username })}</h2>
		<p>{message}</p>
		<form action="/studio/logout" method="post">
			<button type="submit">{m.nav_logout()}</button>
		</form>
	{:else}
		<h2>{m.login_heading()}</h2>
		{#if message}<p role="alert">{message}</p>{/if}
		<form action="/studio/login" method="post">
			<label for="username">{m.login_username()}</label>
			<input id="username" name="username" autocomplete="username" required placeholder={m.login_username()} />
			<label for="password">{m.login_password()}</label>
			<input id="password" name="_password" type="password" autocomplete="current-password" required placeholder={"•".repeat(18)} />
			<button type="submit">{m.nav_login()}</button>
		</form>
	{/if}
</LoginShell>

<!-- Inline the landing wave so embedded browsers need no additional network requests. -->
<svg class="wave" aria-hidden="true" viewBox="0 0 1600 198" preserveAspectRatio="none">
	<defs>
		<linearGradient id="crest" x1="50%" x2="50%" y1="-11%" y2="100%">
			<stop offset="0%" stop-color="#fff" stop-opacity="0" />
			<stop offset="100%" stop-color="#fff" stop-opacity=".1" />
		</linearGradient>
	</defs>
	<path d="M.005 121C311 121 409.898-.25 811 0c400 0 500 121 789 121v77H0s.005-48 .005-77z" fill="url(#crest)" />
</svg>
