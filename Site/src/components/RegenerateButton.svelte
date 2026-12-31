<script lang="ts">
	import { m } from "#lib/paraglide/messages.js"

	const { busy, onclick }: {
		busy: boolean
		onclick?(): void
	} = $props()
</script>

<button type={onclick ? "button" : "submit"} disabled={busy} {onclick}>
	<fa fa-rotate aria-hidden="true" class={{ "animate-spin": busy }}></fa>
	{busy ? m.asset_regenerating() : m.asset_regenerate()}
</button>

<style>
	button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		width: 100%;
		min-height: 45px;
		padding: 0;
		border: none;
		border-radius: var(--rounding);
		background: #242328;
		color: #c6adff;
		font-weight: 550;
		font-size: 15px;
		transition: background 0.16s;
	}
	button:enabled:hover {
		background: #39373f;
	}
	@media (max-width: 767px) {
		button {
			min-height: 44px;
			font-size: 14px;
		}
	}
</style>
