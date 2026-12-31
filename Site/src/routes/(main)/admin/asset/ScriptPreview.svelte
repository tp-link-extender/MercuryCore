<script lang="ts">
	import { formatNumber } from "#lib/i18n.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { scriptPreviewPages } from "./scriptPreview.ts"

	const { id, version }: {
		id: number
		/** The source is unavailable without a file version. */
		version?: string
	} = $props()

	let pages = $state.raw<string[]>([])
	let page = $state(0)
	let loading = $state(false)
	let failed = $state(false)

	/** Whether the source has been loaded, and can be reviewed. */
	export const loaded = (): boolean => pages.length > 0

	async function load(): Promise<void> {
		if (loading || !version) return
		pages = []
		page = 0
		loading = true
		failed = false
		try {
			const response = await fetch(`/admin/asset/script?id=${id}&version=${version}`, {
				cache: "no-store",
				redirect: "error",
			})
			if (!response.ok) throw new Error(`Script source request failed with status ${response.status}`)
			const source: unknown = await response.json()
			if (typeof source !== "string") throw new TypeError("Script source is not a string")
			pages = scriptPreviewPages(source)
		} catch {
			failed = true
		} finally {
			loading = false
		}
	}
</script>

<div class="source flex flex-col gap-2">
	{#if pages.length}
		{#key page}
			<textarea
				readonly
				spellcheck={false}
				wrap="off"
				rows={12}
				class="w-full box-border resize-y overflow-auto p-2 bg-[var(--darker)] text-left text-sm font-mono rounded-1"
				aria-label={m.script_review_source()}
				value={pages[page]}></textarea>
		{/key}
		{#if pages.length > 1}
			<nav class="flex justify-center items-center gap-2" aria-label={m.pagination_label()}>
				<button
					type="button"
					class="btn btn-sm btn-secondary"
					aria-label={m.pagination_previous()}
					onclick={() => page--}
					disabled={page === 0}>
					<fa fa-arrow-left></fa>
				</button>
				<span aria-live="polite">{formatNumber(page + 1)} / {formatNumber(pages.length)}</span>
				<button
					type="button"
					class="btn btn-sm btn-secondary"
					aria-label={m.pagination_next()}
					onclick={() => page++}
					disabled={page === pages.length - 1}>
					<fa fa-arrow-right></fa>
				</button>
			</nav>
		{/if}
	{:else}
		{#if failed || !version}
			<span role="alert" class="text-red-500">{m.script_review_unavailable()}</span>
		{/if}
		{#if version}
			<button type="button" class="btn btn-sm btn-primary" onclick={load} disabled={loading}>
				{loading ? m.script_review_loading() : m.script_review_source()}
			</button>
		{/if}
	{/if}
</div>

<style>
	.source button:hover {
		background: var(--darker);
	}
</style>
