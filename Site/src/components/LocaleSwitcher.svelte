<script lang="ts">
	import type { ClassValue } from "svelte/elements"
	import { localeNames } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import {
		getLocale,
		locales,
		setLocale,
	} from "#lib/paraglide/runtime.js"
	import { updateLocale } from "#lib/session.remote.ts"

	let { user, class: className }: { user?: boolean; class?: ClassValue } =
		$props()

	async function change(event: Event) {
		const locale = (event.currentTarget as HTMLSelectElement)
			.value as (typeof locales)[number]
		if (user) await updateLocale({ locale })
		await setLocale(locale)
	}
</script>

{#if locales.length > 1}
	<select
		onchange={change}
		aria-label={m.language()}
		class={["locale-switcher", className]}
		value={getLocale()}>
		{#each locales as locale (locale)}
			<option value={locale}>{localeNames[locale] ?? locale}</option>
		{/each}
	</select>
{/if}
