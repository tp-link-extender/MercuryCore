import { type } from "arktype"
import sharp from "sharp"
import { m } from "#lib/paraglide/messages.js"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import {
	regeneratePrivateTicket,
	setPlacePrivacy,
	updatePlaceNetwork,
	updatePlaceView,
} from "#lib/server/db/places.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import { readSafeImageBuffer } from "#lib/server/imagePixels.ts"
import { closeAfterPlaceUpdate } from "#lib/server/orbiter.ts"
import { ownedPlace } from "#lib/server/ownership.ts"
import {
	preparePlaceThumbnail,
	savePlaceImages,
} from "#lib/server/placeThumbnail.ts"
import { publishPlace } from "#lib/server/publishPlace.ts"
import { ratelimitRemote, ratelimitRemoteKey } from "#lib/server/ratelimit.ts"
import requestRender from "#lib/server/requestRender.ts"
import { idTest, maxPlayersTest } from "#lib/typeTests.ts"
import type { ClientForm, Issues } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import clientVersions from "../../../../games/create/clientVersions"

const viewSchema = type({
	"description?": "string <= 1000",
	"icon?": formFile,
	id: idTest,
	name: "string <= 100",
	"thumbnail?": formFile,
})
const networkSchema = type({
	clientVersion: type
		.enumerated(...clientVersions)
		.pipe.try(Number)
		.configure({ problem: "must be a valid client version" }),
	id: idTest,
	maxPlayers: maxPlayersTest,
})
const ticketSchema = type({
	id: idTest,
})
const privacySchema = type({
	id: idTest,
	"privateServer?": "boolean",
})
const dataSchema = type({
	file: formFile,
	id: idTest,
})

const uploadLimit = (
	issues: Issues,
	category: "placeUpload" | "placeImageUpload",
	userId: string
): ReturnType<Issues> | undefined =>
	ratelimitRemote(
		issues,
		category,
		getRequestEvent().getClientAddress,
		3600,
		60
	) ?? ratelimitRemoteKey(issues, `${category}User`, userId, 3600, 20)

export const viewForm: ClientForm<typeof viewSchema.inferIn> = form(
	viewSchema,
	async ({ id, name, icon, thumbnail, description }, issues) => {
		const { placeId, user } = await ownedPlace(
			id,
			"You do not have permission to update this page."
		)

		// An empty name would leave the place with no page URL to open
		const nname = name.trim()
		if (!nname) return issues.name("Place must have a name")
		if (icon && icon.size > 1e6) return issues.icon(m.place_icon_size())

		// Every changed description is kept in the place's history, so changes can't be unlimited
		const viewLimit = ratelimitRemoteKey(
			issues,
			"placeView",
			user.id,
			600,
			30
		)
		if (viewLimit) return viewLimit

		if (thumbnail && thumbnail.size > 20e6)
			return issues.thumbnail(m.place_thumbnail_size())
		// Encoding an icon can take several seconds
		if (icon?.size || thumbnail?.size) {
			const limit = uploadLimit(issues, "placeImageUpload", user.id)
			if (limit) return limit
		}

		let preview: Uint8Array | undefined
		if (thumbnail && thumbnail.size > 0)
			try {
				preview = await preparePlaceThumbnail(thumbnail)
			} catch {
				return issues.thumbnail(m.place_thumbnail_invalid())
			}

		let iconImage: Uint8Array | undefined
		if (icon && icon.size > 0)
			try {
				iconImage = await sharp(await readSafeImageBuffer(icon))
					.resize(270, 270)
					.avif({ effort: 6 })
					.toBuffer()
			} catch {
				return issues.icon(m.place_icon_invalid())
			}

		const filteredName = filter(nname)
		const filteredDescription = filter(description || "")
		try {
			const saved = await savePlaceImages(
				placeId,
				{ icon: iconImage, thumbnail: preview },
				version =>
					updatePlaceView(
						placeId,
						filteredName,
						filteredDescription,
						user,
						{
							iconVersion: iconImage ? version : undefined,
							thumbnailVersion: preview ? version : undefined,
						}
					)
			)
			if (!saved) return issues(m.place_view_save_failed())
		} catch (err) {
			console.error("Failed to save place view settings", placeId, err)
			return issues(m.place_view_save_failed())
		}
		return {
			success:
				preview && !autoApproveAssets(user.permissionLevel)
					? m.place_thumbnail_pending()
					: "View settings updated successfully!",
		}
	}
)

export const networkForm: ClientForm<typeof networkSchema.inferIn> = form(
	networkSchema,
	async ({ id, clientVersion, maxPlayers }) => {
		const { placeId } = await ownedPlace(
			id,
			"You do not have permission to update this page."
		)

		await updatePlaceNetwork(placeId, {
			clientVersion,
			maxPlayers,
		})

		// Restart with the updated client version and player limit on the next launch.
		await closeAfterPlaceUpdate(getRequestEvent().fetch, placeId)

		return { success: "Network settings updated successfully!" }
	}
)

export const privacyForm: ClientForm<typeof privacySchema.inferIn> = form(
	privacySchema,
	async ({ id, privateServer }) => {
		const { placeId } = await ownedPlace(
			id,
			"You do not have permission to update this page."
		)

		await setPlacePrivacy(placeId, Boolean(privateServer))
		return { success: "Privacy settings updated successfully!" }
	}
)

export const privatelinkForm: ClientForm<typeof ticketSchema.inferIn> = form(
	ticketSchema,
	async ({ id }) => {
		const { placeId: linkPlaceId } = await ownedPlace(
			id,
			"You do not have permission to update this page."
		)

		await regeneratePrivateTicket(linkPlaceId)
		return { success: "Regenerated!" }
	}
)

export const dataForm: ClientForm<typeof dataSchema.inferIn> = form(
	dataSchema,
	async ({ id, file }, issues) => {
		const { placeId: dataPlaceId, user } = await ownedPlace(
			id,
			"You do not have permission to update this page."
		)

		const { fetch: f } = getRequestEvent()
		const limit = uploadLimit(issues, "placeUpload", user.id)
		if (limit) return limit

		if (file.size === 0) return issues.file("You must upload a place file")
		if (file.size > 100e6)
			return issues.file("File must be less than 100MB in size")
		try {
			if (!(await publishPlace(f, dataPlaceId, file)))
				return issues.file(
					"File must be a Roblox place file (XML or binary)"
				)
		} catch (err) {
			console.error(err)
			return issues.file("Failed to save place file")
		}
		return { success: "Place data updated successfully!" }
	}
)

export const thumbnailForm: ClientForm<typeof ticketSchema.inferIn> = form(
	ticketSchema,
	async ({ id }, issues) => {
		const { placeId, user } = await ownedPlace(
			id,
			m.place_thumbnail_forbidden()
		)
		const limit = ratelimitRemoteKey(issues, "placeThumbnail", user.id, 30)
		if (limit) return limit
		try {
			await requestRender(getRequestEvent().fetch, "Place", placeId)
			return { success: m.place_thumbnail_queued() }
		} catch (err) {
			console.error("Failed to rerender place thumbnail", placeId, err)
			return issues(m.place_thumbnail_failed())
		}
	}
)
