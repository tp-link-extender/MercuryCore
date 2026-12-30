<script lang="ts">
	import type { Snippet } from "svelte"
	import type { ClassValue, HTMLAttributes } from "svelte/elements"

	// The shared label/control/help/issues layout used by the form field components. Layout classes default to the standard row arrangement and can be overridden per component.
	const {
		label = "",
		labelSuffix,
		help = "",
		issues = [],
		forId,
		id,
		helpId,
		alwaysLabel = false,
		class: class_ = "flex flex-wrap pb-8",
		labelClass = "w-full md:w-1/4",
		contentClass = "w-full md:w-3/4",
		children,
		...rest
	}: {
		label?: string
		labelSuffix?: Snippet
		help?: string
		issues?: readonly { message: string }[]
		forId: string | number
		id?: string
		helpId?: string
		alwaysLabel?: boolean
		class?: ClassValue
		labelClass?: ClassValue
		contentClass?: ClassValue
		children: Snippet
	} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "id" | "class"> =
		$props()
</script>

<div data-form-field class={class_} {...rest}>
	{#if alwaysLabel || label}
		<label {id} for={String(forId)} class={labelClass}>
			{label}
			{@render labelSuffix?.()}
		</label>
	{/if}
	<div class={contentClass}>
		{@render children()}

		{#if help}
			<small id={helpId} class="formhelp">
				{@html help}
			</small>
		{/if}

		{#each issues as issue}
			<small class="block text-red-500">
				{issue.message}
			</small>
		{/each}
	</div>
</div>
