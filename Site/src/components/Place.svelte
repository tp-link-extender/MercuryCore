<script lang="ts">
	import fade from "#lib/fade.ts"
	import { formatNumber } from "#lib/i18n.ts"
	import { likePercentage } from "#lib/like2.ts"
	import { tooltip } from "#lib/ui/tooltip.ts"
	import { encode } from "#lib/urlName.ts"

	const {
		place,
		href,
		num,
		total,
		featured = false
	}: {
		place: { id: number; name: string; thumbnail: string } | ({
			id: number
			name: string
			likeCount: number
			dislikeCount: number
			playerCount: number
		} & ({ iconVersion: string } | { thumbnail: number }))
		href?: string
		num: number
		total: number
		featured?: boolean
	} = $props()

	const slug = $derived(encode(place.name))
	const ratio = $derived(
		"likeCount" in place
			? Math.floor(likePercentage(place.likeCount, place.dislikeCount))
			: Number.NaN
	)
	const url = $derived(`/place/${place.id}/${slug}`)
	const wide = $derived("thumbnail" in place && typeof place.thumbnail === "number")
	const image = $derived.by(() => {
		if ("iconVersion" in place) return `${url}/icon?v=${place.iconVersion}`
		if (typeof place.thumbnail === "string") return place.thumbnail
		return `${url}/thumbnail/${place.thumbnail}`
	})
</script>

<a
	in:fade|global={wide ? { duration: 0 } : { num, total }}
	class:featured
	class={["rounded-3 light-text no-underline", wide ? "wide" : "text-center"]}
	{@attach tooltip} data-tooltip={"thumbnail" in place ? place.name : undefined}
	href={href ?? url}>
	<div class={["place-preview rounded-1 overflow-hidden bg-black", { "mb-2": !featured }]}>
		<img
			src={image}
			loading="lazy"
			alt={wide ? "" : place.name}
			class="w-full h-full" />
	</div>
	<p class={["mb-0 pb-1", { "truncate font-semibold": wide }]}>
		{place.name}
	</p>
	{#if "playerCount" in place}
		<span class={wide ? "pr-4" : "float-start pl-1 pt-1"}>
			<fa fa-thumbs-up class="opacity-75"></fa>
			{Number.isNaN(ratio) ? "--" : formatNumber(ratio)}%
		</span>
		<span class={wide ? "" : "float-end pr-1 pt-1"}>
			<fa fa-user class="opacity-75"></fa>
			{formatNumber(place.playerCount)}
		</span>
	{/if}
</a>

<style>
	a {
		line-height: 1.2;
		transition: all 0.2s;
		&:hover {
			transition: all 0.2s;
			& .place-preview::after {
				box-shadow: inset 0 0 4rem 0 rgba(255, 255, 255, 0.133);
			}
		}
	}

	.place-preview {
		aspect-ratio: 1;
		position: relative;
		&::after {
			transition: all 0.3s;
			content: "";
			position: absolute;
			top: 0;
			left: 0;
			width: 100%;
			height: 100%;
		}
	}
	.wide { width: max(154px, calc((100% - 36px) / 3.55)); min-width: 0; }
	.wide .place-preview { aspect-ratio: 16 / 9; border-radius: 11px; }
	.wide img { object-fit: cover; }
	.wide:hover p { color: var(--link); }
	.wide span { color: var(--muted); font-size: 13px; }
	.featured {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 6px 0;
		width: 100%;
	}
	.featured .place-preview, .featured p { grid-column: 1 / -1; }
	.featured p { padding: 6px 0 0; font-size: 20px; font-weight: 640; }
	.featured span { font-size: 15px; }
	@media (max-width: 767px) {
		.featured p { font-size: 18px; padding-top: 4px; }
	}
</style>
