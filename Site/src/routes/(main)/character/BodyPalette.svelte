<script lang="ts">
	import { untrack } from "svelte"
	import { brickNames, brickToHex } from "#lib/brickColours.ts"
	import { type BodyPart, bodyParts } from "#lib/character.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { BodyColours } from "#lib/server/db/appearance.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"

	const {
		colours,
		busy,
		save,
	}: { colours: BodyColours; busy: boolean; save: (draft: BodyColours) => Promise<boolean> } =
		$props()
	const labels = {
		Head: m.asset_body_part_head,
		LeftArm: m.character_left_arm,
		LeftLeg: m.character_left_leg,
		RightArm: m.character_right_arm,
		RightLeg: m.character_right_leg,
		Torso: m.asset_body_part_torso,
	}
	const palette = [
		1001, 1, 208, 1002, 194, 199, 26, 1003, 1029, 226, 5, 1030, 125, 18, 217, 192, 1025, 101,
		1007, 9, 21, 1004, 106, 38, 1014, 1016, 1032, 1015, 104, 1031, 1006, 1026, 1024, 11, 102,
		135, 1013, 23, 1012, 1010, 1011, 1027, 1019, 1018, 107, 151, 29, 28, 141, 1028, 37, 1020,
		1021, 1022, 119, 1008, 1009, 24, 1017, 105, 153, 1023,
	]
	let part = $state<BodyPart>("Head")
	let draft = $state(untrack(() => ({ ...colours })))
	const changed = $derived(bodyParts.some(key => colours[key] !== draft[key]))
</script>

<div class="palette">
	<div class="split">
		<div class="stage">
			<div class="figure">
				{#each bodyParts as key}
					<button
						type="button"
						style:grid-area={key}
						style:background-color="#{brickToHex[draft[key]]}"
						disabled={busy}
						aria-label={labels[key]()}
						aria-pressed={part === key}
						onclick={() => (part = key)}
					></button>
				{/each}
			</div>
		</div>
		<div>
			<div class="flex justify-between pb-3.5">
				<strong>{labels[part]()}</strong><span class="grey-text text-sm" aria-live="polite">
					{brickNames[draft[part]]}
				</span>
			</div>
			<div class="swatches">
				{#each palette as colour}
					<button
						type="button"
						disabled={busy}
						style:background-color="#{brickToHex[colour]}"
						aria-pressed={draft[part] === colour}
						aria-label={brickNames[colour]}
						onclick={() => (draft[part] = colour)}
						{@attach tooltip}
					>
						{#if draft[part] === colour}<fa fa-check></fa>{/if}
					</button>
				{/each}
			</div>
		</div>
	</div>
	<div class="flex justify-end gap-2.5">
		<button
			class="btn btn-tertiary btn-cancel"
			disabled={busy}
			onclick={() => (draft = { ...colours })}
		>
			{m.profile_cancel()}
		</button>
		<button
			class="btn btn-primary"
			disabled={busy || !changed}
			onclick={() => save({ ...draft })}
		>
			{m.character_done()}
		</button>
	</div>
</div>

<style>
	.palette {
		display: grid;
		align-content: space-between;
		min-height: 480px;
		gap: 20px;
		padding-top: 22px;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(155px, 244px) minmax(235px, 1fr);
		gap: 24px;
	}
	.stage {
		display: grid;
		place-items: center;
		border-radius: var(--rounding-lg);
		background: #1e1d21;
		padding: 22px 0;
	}
	.figure {
		width: min(85%, 184px);
		aspect-ratio: 184/240;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		grid-template-rows: 1.2fr 2.2fr 2.2fr;
		gap: 8px;
		grid-template-areas: ". Head Head ." "LeftArm Torso Torso RightArm" ". LeftLeg RightLeg .";
	}
	.figure button,
	.swatches button {
		padding: 0;
		border-radius: 4px;
		border: 1px solid #fff1;
		transition:
			filter 0.15s,
			background 0.2s;
	}
	.figure button:first-child {
		justify-self: center;
		aspect-ratio: 1;
		height: 100%;
		border-radius: 24%;
	}
	.swatches {
		display: grid;
		grid-template-columns: repeat(8, minmax(0, 1fr));
		gap: 8px;
	}
	.swatches button {
		aspect-ratio: 1;
		border-radius: var(--rounding);
		width: 100%;
		display: grid;
		place-items: center;
		color: white;
		text-shadow: 0 1px 3px black;
	}
	button[aria-pressed="true"] {
		outline: 2px solid #c6adff;
		outline-offset: 2px;
	}
	button[aria-pressed]:hover {
		filter: brightness(1.15);
		box-shadow: 0 0 0 1px #fff;
	}
	@media (prefers-reduced-motion: no-preference) {
		button[aria-pressed="true"] {
			animation: select 170ms ease-out;
		}
		@keyframes select {
			from {
				outline-color: transparent;
				outline-offset: 0;
			}
		}
	}
	@media (max-width: 767px) {
		.palette {
			padding-top: 16px;
			min-height: 490px;
			gap: 18px;
		}
		.split {
			grid-template-columns: 1fr;
			gap: 16px;
		}
		.stage {
			padding: 14px 0;
		}
		.figure {
			width: 130px;
			gap: 6px;
		}
	}
</style>
