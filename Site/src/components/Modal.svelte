<script lang="ts">
	// A centred dialog with a title and close button, opened with its open function. Set --modal-width, --modal-height, --modal-background or --modal-padding in style to change its appearance

	import type { Snippet } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { m } from "#lib/paraglide/messages.js"

	const {
		title,
		children,
		class: class_,
		style,
		closeButton = true,
		dismissible = true,
		locked = false,
		onclose,
	}: {
		title: string
		children: Snippet
		class?: ClassValue
		style?: string
		closeButton?: boolean
		/** Whether clicking outside closes it. */
		dismissible?: boolean
		/** Stops it being closed by the user, such as while its form is submitting. */
		locked?: boolean
		onclose?(): void
	} = $props()

	const titleId = $props.id()
	let dialog: HTMLDialogElement | undefined = $state()

	export function open(): void {
		if (!dialog?.open) dialog?.showModal()
	}

	export function close(): void {
		dialog?.close()
	}

	export const isOpen = (): boolean => dialog?.open ?? false
</script>

<dialog
	bind:this={dialog}
	closedby={dismissible && !locked ? "any" : "closerequest"}
	aria-labelledby={titleId}
	class="light-text"
	{style}
	oncancel={event => {
		// Cancelling a file picker inside also fires a cancel event, which bubbles
		if (locked && event.target === dialog) event.preventDefault()
	}}
	onpointerdown={event => {
		// For browsers without closedby. The content covers the whole dialog, so only its backdrop is a target
		if (dismissible && !locked && event.target === dialog) close()
	}}
	{onclose}>
	<div class={["content", class_]}>
		<header>
			<h2 id={titleId}>{title}</h2>
			{#if closeButton}
				<button type="button" aria-label={m.common_close()} disabled={locked} onclick={close}>
					<fa fa-xmark aria-hidden="true"></fa>
				</button>
			{/if}
		</header>
		{@render children()}
	</div>
</dialog>

<style>
	dialog {
		width: min(var(--modal-width, 28rem), 92vw);
		height: var(--modal-height, fit-content);
		max-height: 90dvh;
		padding: 0;
		overflow-y: auto;
		background: var(--modal-background, var(--background));
		border: 1px solid var(--accent2);
		border-radius: var(--rounding-xl);
		box-shadow: 0 8px 32px #0006;
	}
	dialog::backdrop { background: rgb(0 0 0 / 65%); }
	.content {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 18px;
		padding: var(--modal-padding, 18px 22px 22px);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	h2 {
		min-width: 0;
		font-size: 21px;
		font-weight: 650;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	button {
		display: grid;
		place-items: center;
		flex: none;
		width: 40px;
		height: 40px;
		padding: 0;
		border: 0;
		border-radius: var(--rounding);
		background: none;
		color: var(--muted, var(--grey-text));
		font-size: 20px;
		cursor: pointer;
	}
	button:enabled:hover { background: #352459; color: white; }
	button:disabled { opacity: .5; cursor: default; }
	@media (prefers-reduced-motion: no-preference) {
		dialog[open] { animation: enter 220ms ease-out; }
		dialog[open]::backdrop { animation: dim 180ms ease-out; }
	}
	@keyframes enter {
		from { opacity: 0; transform: translateY(8px); }
	}
	@keyframes dim {
		from { opacity: 0; }
	}
	@media (max-width: 767px) {
		.content { padding: var(--modal-padding, 14px 16px 20px); }
		button { width: 44px; height: 44px; }
	}
</style>
