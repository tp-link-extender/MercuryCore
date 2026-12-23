<script lang="ts">
	// Link to a place used on Home, Search and in Studio.

	import fade from "#lib/fade.ts"
	import { likePercentage } from "#lib/like2.ts"
	import { encode } from "#lib/urlName.ts"

	const {
		place,
		href,
		num,
		total
	}: {
		place: { id: number; name: string; thumbnail: string } | {
			id: number
			name: string
			likeCount: number
			dislikeCount: number
			playerCount: number
			iconVersion: string
		}
		href?: string
		num: number
		total: number
	} = $props()

	const slug = $derived(encode(place.name))
	const ratio = $derived(
		"likeCount" in place
			? Math.floor(likePercentage(place.likeCount, place.dislikeCount))
			: Number.NaN
	)
	const image = $derived(
		"thumbnail" in place
			? place.thumbnail
			: `/place/${place.id}/${slug}/icon?v=${place.iconVersion}`
	)
</script>

<a
	in:fade|global={{ num, total }}
	class="rounded-3 text-center light-text no-underline"
	title={"thumbnail" in place ? place.name : undefined}
	href={href ?? `/place/${place.id}/${slug}`}>
	<div class="place-preview rounded-1 mb-2 overflow-hidden bg-black">
		<img
			src={image}
			loading="lazy"
			alt={place.name}
			class="w-full h-full" />
	</div>
	<p class="mb-0 pb-1">
		{place.name}
	</p>
	{#if "playerCount" in place}
		<span class="float-start pl-1 pt-1">
			<fa fa-thumbs-up class="opacity-75"></fa>
			{Number.isNaN(ratio) ? "--" : ratio}%
		</span>
		<span class="float-end pr-1 pt-1">
			<fa fa-user class="opacity-75"></fa>
			{place.playerCount}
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
</style>
