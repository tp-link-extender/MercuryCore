<script lang="ts">
	import { untrack } from "svelte"
	import Form from "#components/forms/Form.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { stylingForm } from "./settings.remote.js"

	const { data }: { data: import("./$types").PageData } = $props()

	let { user } = $derived(data)

	const defaultCss = untrack(
		() => user.css || `/* ${m.account_css_default()} */\n`
	)
</script>

<Form formData={stylingForm} submit="<fa fa-save></fa> {m.account_save_changes()}">
	<Textarea
		formData={stylingForm}
		rows={15}
		name="css"
		defaultValue={defaultCss}
		label={m.account_custom_css()}
		placeholder={m.develop_asset_description_placeholder({ maxLength: formatNumber(10000) })}
		help={m.account_custom_css_help()} />

	<span class="pr-2">
		<button
			class="btn btn-secondary"
			type="button"
			onclick={() => {
				const css = stylingForm.fields.css.value()
				if (!css) return
				let style = document.getElementById("custom-css")
				if (!style) style = document.createElement("style")

				style.id = "custom-css"
				style.textContent = css
				document.body.appendChild(style)
			}}>
			{m.account_preview()}
		</button>
	</span>
</Form>
