import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import { ownsOne } from "economy/api"
import { Place, User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { assetRegex } from "#lib/paramTests.ts"
import { appleCatalogue, type NoteSong } from "#lib/server/appleMusic.ts"
import { authorise } from "#lib/server/auth.ts"
import { prepareBanner } from "#lib/server/bannerImage.ts"
import { updateProfile } from "#lib/server/db/accounts.ts"
import { placeFlagsOf } from "#lib/server/db/places.ts"
import { dbQuery, dbQueryOne } from "#lib/server/db/query.ts"
import saveNoteQuery from "#lib/server/db/social/saveNote.surql"
import updateNoteTextQuery from "#lib/server/db/social/updateNoteText.surql"
import { economyConnFailedMessage } from "#lib/server/economy.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import { selectBanner, submitBanner } from "#lib/server/profileBanner.ts"
import { ratelimitKey, ratelimitRemoteKey } from "#lib/server/ratelimit.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { command, form, getRequestEvent } from "$app/server"
import { parseLayout } from "./profileLayout.ts"

export const saveLayout = form(
	type({
		"banner?": formFile,
		layout: "string <= 512",
		"place?": "string <= 32",
	}),
	async ({ layout, banner, place }, issues) => {
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)
		const parsed = parseLayout(layout)
		if (!parsed) invalid(issues(m.profile_invalid()))
		const limit = ratelimitRemoteKey(
			issues,
			"profileLayout",
			user.id,
			600,
			60
		)
		if (limit) invalid(limit)
		const ownsGame = async (id: number): Promise<boolean> => {
			const owned = await ownsOne(f, new User(user.id), new Place(id))
			if (!owned.ok) invalid(issues(economyConnFailedMessage()))
			return owned.value
		}
		if (parsed.featuredGame != null) {
			const id = parsed.featuredGame
			if (
				!(await ownsGame(id)) ||
				(await placeFlagsOf(id))?.privateServer !== false
			)
				invalid(issues(m.profile_place_invalid()))
		}
		const saved = JSON.stringify(parsed)
		if (banner) {
			if (place !== undefined) invalid(issues(m.profile_invalid()))
			const uploadLimit = ratelimitRemoteKey(
				issues,
				"profileBanner",
				user.id,
				600,
				10
			)
			if (uploadLimit) invalid(uploadLimit)
			const image = await prepareBanner(banner).catch(() =>
				invalid(issues.banner(m.profile_banner_invalid()))
			)
			await submitBanner(user, saved, image)
		} else if (place !== undefined) {
			const id = place === "default" ? undefined : Number(place)
			if (id !== undefined) {
				if (
					!assetRegex.test(place) ||
					!id ||
					(id !== parsed.featuredGame && !(await ownsGame(id)))
				)
					invalid(issues.place(m.profile_place_invalid()))
			}
			if (!(await selectBanner(user.id, saved, id)))
				invalid(issues.place(m.profile_place_invalid()))
		} else
			await dbQuery("UPDATE $user SET profileLayout = $layout", {
				layout: saved,
				user: Record("user", user.id),
			})
		return { success: m.account_profile_updated() }
	}
)

export const searchNoteSongs = command(
	type("1 <= string <= 100"),
	async term => {
		const { user } = await authorise(getRequestEvent().locals)
		if (!term.trim()) return []
		if (ratelimitKey("profileMusic", user.id, 60, 10)) return null
		return appleCatalogue.search(term, user.id).catch(() => null)
	}
)

export const saveNote = form(
	type({
		"remove?": "'yes'",
		text: "string <= 60",
		"track?": "string <= 16",
	}),
	async ({ text, remove, track }, issues) => {
		const { user } = await authorise(getRequestEvent().locals)
		const limit = ratelimitRemoteKey(
			issues,
			"profileNote",
			user.id,
			600,
			30
		)
		if (limit) invalid(limit)
		const content = filter(text.trim())
		if (!remove && ((!content && !track) || content.length > 60))
			invalid(issues.text(m.profile_note_invalid()))
		const note = Record("profileNote", user.id)
		let song: NoteSong | undefined
		if (!remove && track) {
			const id = Number(track)
			if (!/^[1-9]\d*$/.test(track) || !Number.isSafeInteger(id))
				invalid(issues.track(m.profile_music_unavailable()))
			// Keep the saved metadata only if the same song is still on this user's live Note.
			const updated = await dbQueryOne<typeof note>(updateNoteTextQuery, {
				note,
				text: content,
				track: id,
			})
			if (updated) return { success: m.account_profile_updated() }
			song = await appleCatalogue.find(id, user.id).catch(() => undefined)
			if (!song) invalid(issues.track(m.profile_music_unavailable()))
		}
		await dbQuery(saveNoteQuery, {
			note,
			remove: remove === "yes",
			song: song ?? null,
			text: content,
		})
		return { success: m.account_profile_updated() }
	}
)

export const saveAbout: ClientForm<{ description?: string }> = form(
	type({ "description?": "string <= 1000" }),
	async ({ description }, issues) => {
		const { user } = await authorise(getRequestEvent().locals)
		const limit = ratelimitRemoteKey(issues, "profile", user.id, 600, 30)
		if (limit) invalid(limit)
		await updateProfile(user.id, {
			description: description && filter(description),
		})
		return { success: m.account_profile_updated() }
	}
)
