<script lang="ts">
	import { tick } from "svelte"
	import EllipsisMenu from "#components/EllipsisMenu.svelte"
	import { bodyParts } from "#lib/character.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { BodyColours } from "#lib/server/db/appearance.ts"
	import type { Outfit } from "#lib/server/db/outfits.ts"
	import { changeOutfit } from "./character.remote"
	import { outfitAction } from "./outfitAction.ts"
	import WearingMark from "./WearingMark.svelte"

	const {
		outfits,
		items,
		colours,
		image,
		busy,
		run,
		message,
	}: {
		outfits: Outfit[]
		items: Set<number>
		colours: BodyColours
		image: string
		busy: boolean
		run: (operation: () => Promise<boolean>) => Promise<boolean>
		message: string
	} = $props()

	const headings = {
		save: m.character_save,
		rename: m.character_rename_title,
		replace: m.character_replace,
		delete: m.character_delete,
	}
	let dialog: HTMLDialogElement
	let input = $state<HTMLInputElement>()
	let action = $state<keyof typeof headings>("save")
	let selected = $state<Outfit>()
	let name = $state("")
	let submitted = $state(false)
	const writing = $derived(action === "save" || action === "rename")
	const thumbnail = (outfit: Outfit): string => `/api/outfit/${outfit.id}?v=${outfit.version}`
	const active = (look: Outfit): boolean =>
		look.items.length === items.size &&
		look.items.every(id => items.has(id)) &&
		bodyParts.every(key => colours[key] === look.colours[key])

	async function open(next: keyof typeof headings, look?: Outfit): Promise<void> {
		selected = look
		action = next
		name = next === "rename" ? (look?.name ?? "") : ""
		submitted = false
		await tick()
		dialog.showModal()
		if (writing) input?.select()
	}

	async function submit(event: SubmitEvent): Promise<void> {
		event.preventDefault()
		submitted = true
		if (await run(() => changeOutfit(outfitAction(action, name, selected?.id)))) dialog.close()
	}
</script>

<div class="looks">
	{#each outfits as look (look.id)}
		<div class="look">
			<button
				class="wear"
				disabled={busy}
				aria-label={m.character_wear({ name: look.name })}
				aria-pressed={active(look)}
				onclick={() => run(() => changeOutfit({ action: "wear", id: look.id }))}
			>
				<img loading="lazy" alt="" src={thumbnail(look)} />
				{#if active(look)}<WearingMark />{/if}
			</button>
			<div class="flex items-center justify-between gap-1 pt-1">
				<strong class="truncate">{look.name}</strong>
				<EllipsisMenu label={m.character_manage({ name: look.name })}>
					<div role="menu" class="manage">
						<button
							role="menuitem"
							class="light-text"
							disabled={busy}
							onclick={() => open("rename", look)}
						>
							<fa fa-pen></fa>{m.character_rename()}
						</button>
						<button
							role="menuitem"
							class="light-text"
							disabled={busy}
							onclick={() => open("replace", look)}
						>
							<fa fa-rotate></fa>{m.character_replace()}
						</button>
						<button
							role="menuitem"
							disabled={busy}
							class="danger"
							onclick={() => open("delete", look)}
						>
							<fa fa-trash></fa>{m.comment_delete()}
						</button>
					</div>
				</EllipsisMenu>
			</div>
		</div>
	{/each}
	<button class="create" disabled={busy} onclick={() => open("save")}>
		<fa fa-plus class="text-xl"></fa>{m.character_save_current()}
	</button>
</div>
<dialog
	bind:this={dialog}
	class="light-text"
	aria-labelledby="outfit-title"
	oncancel={event => {
		if (busy) event.preventDefault()
	}}
>
	<form onsubmit={submit}>
		<div class="flex items-center justify-between">
			<h2 id="outfit-title">{headings[action]()}</h2>
			<button
				class="close"
				type="button"
				aria-label={m.common_close()}
				disabled={busy}
				onclick={() => dialog.close()}
			>
				<fa fa-xmark></fa>
			</button>
		</div>
		<img
			class="mini"
			src={selected && action !== "replace" ? thumbnail(selected) : image}
			alt=""
		/>
		{#if writing}
			<label>
				{m.character_name()}<input
					bind:this={input}
					bind:value={name}
					maxlength="32"
					required
					autocomplete="off"
					placeholder={m.character_placeholder()}
				/>
			</label>
		{:else if selected}
			<p>
				{action === "delete"
					? m.character_confirm_delete({ name: selected.name })
					: m.character_confirm_replace({ name: selected.name })}
			</p>
		{/if}
		{#if submitted && message}<p role="alert" class="danger">{message}</p>{/if}
		<div class="flex justify-end gap-2.5">
			<button
				type="button"
				class="btn btn-tertiary btn-cancel"
				disabled={busy}
				onclick={() => dialog.close()}
			>
				{m.profile_cancel()}
			</button>
			<button
				class={["btn", "btn-primary", { delete: action === "delete" }]}
				disabled={busy || (writing && !name.trim())}
			>
				{action === "rename" ? m.asset_save_changes() : headings[action]()}
			</button>
		</div>
	</form>
</dialog>

<style>
	.looks {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		align-items: start;
		gap: 20px 14px;
		padding-top: 14px;
	}
	.look {
		min-width: 0;
		font-size: 15px;
	}
	.wear,
	.create {
		position: relative;
		width: 100%;
		aspect-ratio: 1;
		border-radius: 11px;
		border: 0;
		padding: 0;
		background: #1e1d21;
		display: grid;
		place-items: center;
		overflow: hidden;
	}
	.wear img {
		position: absolute;
		width: 100%;
		height: 100%;
		object-fit: contain;
		transform: translateY(2%);
	}
	.wear[aria-pressed="true"]::after,
	.wear:enabled:hover::after {
		content: "";
		position: absolute;
		inset: 0;
		border: 2px solid #9966ff;
		border-radius: inherit;
	}
	.create {
		display: flex;
		justify-content: center;
		flex-direction: column;
		gap: 8px;
		border: 1px dashed #69548c;
		background: #191520;
		color: #c6adff;
		font-size: 14px;
	}
	.create:hover {
		background: #291b41;
	}
	.look :global(.dropdown-trigger),
	.close {
		display: grid;
		place-items: center;
		width: 31px;
		height: 31px;
		border-radius: 7px;
		color: #bbb8c6;
		border: 0;
		background: none;
	}
	.manage {
		display: grid;
		border: 1px solid #353339;
		border-radius: 12px;
		background: #232227;
		padding: 5px;
		min-width: 165px;
		box-shadow: 0 8px 24px #0006;
	}
	.manage button {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 11px 10px;
		border-radius: 7px;
		font-size: 14px;
		font-weight: 500;
		background: none;
		border: 0;
	}
	.manage button:hover,
	.close:hover {
		background: #35323c;
	}
	.danger {
		color: #ff939c;
	}
	dialog {
		position: fixed;
		inset: 0;
		margin: auto;
		background: #1e1d21;
		padding: 22px;
		border-radius: 16px;
		border: 1px solid #353339;
		width: min(380px, 93%);
	}
	dialog::backdrop {
		background: #000a;
	}
	form {
		display: grid;
		gap: 18px;
	}
	.mini {
		justify-self: center;
		width: 180px;
		aspect-ratio: 1;
		background: #242328;
		border-radius: 11px;
	}
	label {
		display: grid;
		gap: 9px;
		font-size: 15px;
		font-weight: 600;
	}
	input {
		font-size: 16px;
		font-weight: 400;
		padding: 10px 12px;
		border-radius: 8px;
		border: 1px solid #45424e;
		background: #0f0e11;
		width: 100%;
	}
	.btn.delete {
		background: #b32f47;
	}
	@media (prefers-reduced-motion: no-preference) {
		dialog[open] {
			animation: enter 220ms ease-out;
		}
		dialog[open]::backdrop {
			animation: dim 180ms ease-out;
		}
		@keyframes enter {
			from {
				opacity: 0;
				transform: translateY(8px);
			}
		}
		@keyframes dim {
			from {
				opacity: 0;
			}
		}
	}
	@media (max-width: 767px) {
		.looks {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: 15px 11px;
		}
		.look :global(.dropdown-trigger) {
			height: 37px;
			width: 37px;
		}
		.look {
			font-size: 14px;
		}
		.create {
			font-size: 13px;
		}
	}
</style>
