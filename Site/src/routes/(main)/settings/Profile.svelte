<script lang="ts">
	import Form from "#components/forms/Form.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { profileForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	let { user } = $derived(data)
</script>

<Form formData={profileForm} submit="<fa fa-save></fa> {m.account_save_changes()}">
	{#if data.themes.length > 1}
		<Select
			formData={profileForm}
			options={Object.values(data.themes)}
			selected={data.themes[user.theme]}
			name="theme"
			label={m.account_theme()} />

		<hr class="grey-text pb-6" />
	{:else}
		<!-- The profile schema still requires a theme, so the only one is sent without a dropdown -->
		<input {...profileForm.fields.theme.as("hidden", data.themes[0])} />
	{/if}

	<Textarea
		formData={profileForm}
		name="description"
		defaultValue={data.profile.description || ""}
		label={m.studio_description()}
		placeholder={m.develop_asset_description_placeholder({ maxLength: formatNumber(1000) })}
		help={m.account_description_help()}
		rows={3} />
</Form>
