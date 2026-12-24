<script module lang="ts">
	import { createSubscriber } from "svelte/reactivity"

	// One timer is shared by every timestamp on the page, and only runs while any are shown
	const subscribe = createSubscriber(update => {
		const timer = setInterval(update, 30e3)
		return () => clearInterval(timer)
	})
</script>

<script lang="ts">
	import { onMount } from "svelte"
	import type { ClassValue } from "svelte/elements"
	import { formatDateTime, formatRelative } from "#lib/i18n.ts"

	const {
		date,
		class: class_
	}: {
		date: Date | number | string
		class?: ClassValue
	} = $props()

	const id = $props.id()

	let mounted = $state(false)
	onMount(() => {
		mounted = true
	})
	const value = $derived(new Date(date))
	// The server's time zone isn't the visitor's, so it gives the exact time in UTC until mounted
	const exact = $derived(
		formatDateTime(value, undefined, mounted ? undefined : "UTC")
	)
	const relative = (): string => {
		subscribe()
		return formatRelative(value, Date.now())
	}

	let balloon = $state<HTMLSpanElement>()

	// A popover is drawn above everything, so cards and scrolling tables can't clip it, and it never widens the page
	function show(e: MouseEvent): void {
		const target = e.currentTarget
		if (!(target instanceof HTMLElement) || !balloon) return
		balloon.showPopover()

		const anchor = target.getBoundingClientRect()
		const centre = anchor.left + anchor.width / 2
		const edge = document.documentElement.clientWidth - balloon.offsetWidth - 4
		const left = Math.max(4, Math.min(centre - balloon.offsetWidth / 2, edge))
		balloon.style.left = `${left}px`
		balloon.style.top = `${anchor.bottom}px`
		balloon.style.setProperty("--arrow", `${centre - left}px`)
	}

	const hide = (): void => balloon?.hidePopover()
</script>

<!-- The balloon is fixed in place, so it is closed rather than left behind when the page scrolls -->
<svelte:window onscrollcapture={hide} />

<!-- Hovering only shows extra detail, which the description also gives to screen readers -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<time
	datetime={value.toISOString()}
	aria-describedby={id}
	class={class_}
	onmouseenter={show}
	onmouseleave={hide}>{relative()}</time>
<span {id} bind:this={balloon} popover="manual" role="tooltip" class="balloon">{exact}</span>

<style>
	/* Looks like the tooltips in tooltip.css */
	.balloon {
		position: fixed;
		inset: auto;
		margin: 0;
		overflow: visible;
		border: 0;
		border-radius: 0.5rem;
		padding: 0.25rem 0.5rem;
		width: max-content;
		translate: 0 0.7rem;
		font-size: 0.875rem;
		font-style: normal;
		font-weight: 500;
		color: #000;
		background: rgba(255, 255, 255, 0.624);
		pointer-events: none;
		opacity: 0;
		transition:
			opacity 0.3s ease-in-out,
			display 0.3s allow-discrete,
			overlay 0.3s allow-discrete;

		&::before {
			content: "";
			position: absolute;
			bottom: 100%;
			left: var(--arrow, 50%);
			translate: -50% 0;
			border: 0.35rem solid transparent;
			border-bottom-color: rgba(255, 255, 255, 0.624);
		}

		&:popover-open {
			opacity: 1;

			@starting-style {
				opacity: 0;
			}
		}
	}
</style>
