import { redirect } from "@sveltejs/kit"
import { inventory } from "economy/api"
import { Place, User } from "economy/types"
import sharp from "sharp"
import { render } from "svelte/server"
import config from "#lib/server/config.ts"
import { type StudioPlace, studioPlacesOf } from "#lib/server/db/places.ts"
import { toRawId } from "#lib/server/recordId.ts"
import { studioPage } from "../studioPage.ts"
import type { RequestEvent } from "./$types"
import css from "./places.css?raw"
import StudioPlaces from "./StudioPlaces.svelte"

// Embed only small PNGs so the native browser needs no access to other Site routes.
async function navbarImage(path: string): Promise<string> {
	const data = await sharp(path).resize(80, 80).png().toBuffer()
	return `data:image/png;base64,${data.toString("base64")}`
}

let logo: string | undefined

export async function GET({
	locals,
	fetch: f,
}: RequestEvent): Promise<Response> {
	const { session, user, moderated } = locals
	if (!session || !user || moderated) redirect(303, "/studio/login")

	let places: StudioPlace[] | undefined
	try {
		const owned = await inventory(f, new User(user.id))
		if (owned.ok) {
			const ids = [...owned.value.One]
				.filter(item => item instanceof Place)
				.map(item => item.ID)
			places = await studioPlacesOf(ids)
		}
	} catch (err) {
		console.error("Failed to load Studio places", err)
	}

	const avatar = await navbarImage(
		`../data/avatars/${toRawId(user.id)}-head.png`
	).catch(() => navbarImage("static/dots.png"))
	logo ??= await navbarImage(`../Assets/${config.Branding.Icon}`).catch(() =>
		navbarImage("static/dots.png")
	)
	const document = await render(StudioPlaces, {
		props: { name: config.Name, places, user, avatar, icon: logo },
	})
	return studioPage(locals, document, css)
}
