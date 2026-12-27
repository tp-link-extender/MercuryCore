<script lang="ts">
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"

	const { serial }: { serial: number } = $props()
	const number = $derived(formatNumber(serial))
</script>

<span class="inline-flex rounded bg-blue-600 px-1.5 py-0.5 text-11px font-bold leading-tight text-white shadow-sm">
	<span class="sr-only">{m.limited_serial({ number })}</span>
	<span class="text-white" aria-hidden="true">#{number}</span>
</span>
