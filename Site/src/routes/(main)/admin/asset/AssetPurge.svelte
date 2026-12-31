<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"
	import { purgeForm } from "./actions.remote.js"

	const { asset, popoverId }: {
		asset: { id: number; name: string }
		popoverId: string
	} = $props()

	const purge = $derived(purgeForm.for(asset.id))
</script>

<div id={popoverId} class="light-text p-4 w-120 max-w-90vw" popover="auto">
	<h2 class="text-base">{m.admin_purge_heading({ name: asset.name })}</h2>

	<p>{m.admin_purge_confirm()}</p>
	<p>
		<strong>
			{m.admin_purge_warning()}
		</strong>
		{m.admin_purge_last_resort()}
	</p>

	<div class="flex flex-wrap gap-3">
		<form {...purge}>
			<button class="btn btn-danger bg-red-900 border-red-900">
				{m.admin_purge_yes()}
			</button>
		</form>
		<button
			class="btn btn-dark"
			popovertarget={popoverId}
			popovertargetaction="hide">
			{m.admin_purge_misinput()}
		</button>
	</div>
</div>
