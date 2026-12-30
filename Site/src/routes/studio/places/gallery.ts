import { type RequestEvent, redirect } from "@sveltejs/kit"
import { prices } from "economy/api"
import sharp from "sharp"
import type { ComponentProps } from "svelte"
import { render } from "svelte/server"
import config from "#lib/server/config.ts"
import { avatarOf } from "#lib/server/db/appearance.ts"
import { type StudioPlace, studioPlacesOf } from "#lib/server/db/places.ts"
import { avatarPath } from "#lib/server/images.ts"
import { placeAvailability } from "#lib/server/placeLimit.ts"
import { studioPage } from "../studioPage.ts"
import css from "./places.css?raw"
import StudioPlaces from "./StudioPlaces.svelte"

// Embed only small PNGs so the native browser needs no access to other Site routes.
async function navbarImage(path: string): Promise<string> {
	const data = await sharp(path).resize(80, 80).png().toBuffer()
	return `data:image/png;base64,${data.toString("base64")}`
}

let logo: string | undefined

export async function gallery(
	{ locals, fetch: f, url }: RequestEvent,
	mode: "develop" | "publish" | "create"
): Promise<Response> {
	const { session, user, moderated } = locals
	if (!session || !user || moderated) redirect(303, "/studio/login")

	const { ids, limit, issue } = await placeAvailability(
		f,
		user,
		mode !== "create"
	)
	let places: StudioPlace[] | undefined
	let price: string | undefined
	if (mode === "create" && !issue) {
		const result = await prices(f)
		if (result.ok) price = String(result.value.placePrice)
	} else if (mode !== "create" && ids)
		try {
			places = await studioPlacesOf(ids)
		} catch (err) {
			console.error("Failed to load Studio places", err)
		}

	return renderGallery(locals, user, {
		creationIssue: issue,
		legacy: mode !== "develop" && url.searchParams.get("studio") === "2013",
		limit,
		mode,
		placeCount: ids?.length,
		places,
		price,
	})
}

export async function renderGallery(
	locals: App.Locals,
	user: SessionUser,
	props: Omit<
		ComponentProps<typeof StudioPlaces>,
		"avatar" | "currency" | "icon" | "name" | "user"
	>
): Promise<Response> {
	const avatar = await navbarImage(
		`${avatarPath(user.id, (await avatarOf(user.username))?.version)}-head.png`
	).catch(() => navbarImage("static/dots.png"))
	logo ??= await navbarImage(`../Assets/${config.Branding.Icon}`).catch(() =>
		navbarImage("static/dots.png")
	)
	const document = await render(StudioPlaces, {
		props: {
			avatar,
			...props,
			currency: config.CurrencySymbol,
			icon: logo,
			name: config.Name,
			user,
		},
	})
	return studioPage(locals, document, css)
}
