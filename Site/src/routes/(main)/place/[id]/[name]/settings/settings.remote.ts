import { invalid } from "@sveltejs/kit"
import { type } from "arktype"
import sharp from "sharp"
import { m } from "#lib/paraglide/messages.js"
import { autoApproveAssets } from "#lib/permissionLevels.ts"
import {
	cancelSavedDataPurge,
	purgeSavedData,
	reserveSavedData,
} from "#lib/server/db/dataStores.ts"
import {
	regeneratePrivateTicket,
	setPlacePrivacy,
	updatePlaceNetwork,
	updatePlaceView,
} from "#lib/server/db/places.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import { readSafeImageBuffer } from "#lib/server/imagePixels.ts"
import {
	closeAfterPlaceUpdate,
	drainGameserver,
	listGameservers,
} from "#lib/server/orbiter.ts"
import { ownedPlace } from "#lib/server/ownership.ts"
import {
	preparePlaceThumbnail,
	savePlaceImages,
} from "#lib/server/placeThumbnail.ts"
import { publishPlace } from "#lib/server/publishPlace.ts"
import { purgePlace } from "#lib/server/purge.ts"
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
		.configure({ problem: () => m.place_client_version_invalid() }),
	"gearsEnabled?": "boolean",
	id: idTest,
	maxPlayers: maxPlayersTest,
	"mobileEnabled?": "boolean",
})
const ticketSchema = type({
	id: idTest,
})
const purgeSchema = type({ confirmation: "string", id: idTest })
const privacySchema = type({
	access: type.enumerated("everyone", "link", "closed"),
	id: idTest,
})
const dataSchema = type({
	file: formFile,
	id: idTest,
})

const editablePlace = (id: string): ReturnType<typeof ownedPlace> =>
	ownedPlace(id, m.place_update_forbidden())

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
		const { placeId, user } = await editablePlace(id)

		// An empty name would leave the place with no page URL to open
		const nname = name.trim()
		if (!nname) invalid(issues.name(m.place_name_required()))
		if (icon && icon.size > 1e6) invalid(issues.icon(m.place_icon_size()))

		// Every changed description is kept in the place's history, so changes can't be unlimited
		const viewLimit = ratelimitRemoteKey(
			issues,
			"placeView",
			user.id,
			600,
			30
		)
		if (viewLimit) invalid(viewLimit)

		if (thumbnail && thumbnail.size > 20e6)
			invalid(issues.thumbnail(m.place_thumbnail_size()))
		// Encoding an icon can take several seconds
		if (icon?.size || thumbnail?.size) {
			const limit = uploadLimit(issues, "placeImageUpload", user.id)
			if (limit) invalid(limit)
		}

		let preview: Uint8Array | undefined
		if (thumbnail && thumbnail.size > 0)
			try {
				preview = await preparePlaceThumbnail(thumbnail)
			} catch {
				invalid(issues.thumbnail(m.place_thumbnail_invalid()))
			}

		let iconImage: Uint8Array | undefined
		if (icon && icon.size > 0)
			try {
				iconImage = await sharp(await readSafeImageBuffer(icon))
					.resize(270, 270)
					.avif({ effort: 6 })
					.toBuffer()
			} catch {
				invalid(issues.icon(m.place_icon_invalid()))
			}

		const filteredName = filter(nname)
		const filteredDescription = filter(description || "")
		let saved: Awaited<ReturnType<typeof savePlaceImages>> | undefined
		try {
			saved = await savePlaceImages(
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
		} catch (err) {
			console.error("Failed to save place view settings", placeId, err)
		}
		if (!saved) invalid(issues(m.place_view_save_failed()))
		return {
			success:
				preview && !autoApproveAssets(user.permissionLevel)
					? m.place_thumbnail_pending()
					: m.place_view_saved(),
		}
	}
)

export const networkForm: ClientForm<typeof networkSchema.inferIn> = form(
	networkSchema,
	async ({ id, clientVersion, gearsEnabled, maxPlayers, mobileEnabled }) => {
		const { placeId } = await editablePlace(id)

		await updatePlaceNetwork(placeId, {
			clientVersion,
			gearsEnabled: gearsEnabled ?? false,
			maxPlayers,
			// The 2013 Client cannot use mobile. Keep the preference for a later version switch.
			...(clientVersion === 2016 && {
				mobileEnabled: mobileEnabled ?? false,
			}),
		})

		// Apply the updated settings on the next launch.
		await closeAfterPlaceUpdate(getRequestEvent().fetch, placeId)

		return { success: m.place_network_saved() }
	}
)

export const purgeForm: ClientForm<typeof purgeSchema.inferIn> = form(
	purgeSchema,
	async ({ id, confirmation }, issues) => {
		const access = await ownedPlace(id, m.place_purge_forbidden())
		const { placeId, place, user } = access
		const { fetch: f } = getRequestEvent()
		const limit = ratelimitRemoteKey(issues, "placePurge", user.id, 60, 5)
		if (limit) invalid(limit)

		const result = await purgePlace(access, confirmation, {
			drain: () => drainGameserver(f, placeId),
			list: () => listGameservers(f),
			release: token => cancelSavedDataPurge(placeId, token),
			remove: token => purgeSavedData(placeId, place.name, token),
			reserve: () => reserveSavedData(placeId, place.name),
			stillOwns: async () =>
				(await ownedPlace(id, m.place_purge_forbidden())).isOwner,
		}).catch((err: unknown) => {
			console.error("Failed to purge saved data", placeId, err)
			return "failed" as const
		})
		if (result === "forbidden") invalid(issues(m.place_purge_forbidden()))
		if (result === "mismatch") invalid(issues(m.place_purge_mismatch()))
		if (result === "shutdown") invalid(issues(m.place_purge_shutdown()))
		if (result !== "success") invalid(issues(m.place_purge_failed()))
		return { success: m.place_purge_success() }
	}
)

export const privacyForm: ClientForm<typeof privacySchema.inferIn> = form(
	privacySchema,
	async ({ id, access }) => {
		const { placeId } = await editablePlace(id)

		await setPlacePrivacy(placeId, access)
		return { success: m.place_privacy_saved() }
	}
)

export const privatelinkForm: ClientForm<typeof ticketSchema.inferIn> = form(
	ticketSchema,
	async ({ id }) => {
		const { placeId } = await editablePlace(id)

		await regeneratePrivateTicket(placeId)
		return { success: m.place_link_regenerated() }
	}
)

export const dataForm: ClientForm<typeof dataSchema.inferIn> = form(
	dataSchema,
	async ({ id, file }, issues) => {
		const { placeId, user } = await editablePlace(id)

		const { fetch: f } = getRequestEvent()
		const limit = uploadLimit(issues, "placeUpload", user.id)
		if (limit) invalid(limit)

		if (file.size === 0) invalid(issues.file(m.place_file_required()))
		if (file.size > 100e6) invalid(issues.file(m.place_file_too_large()))
		let published: boolean
		try {
			published = await publishPlace(f, placeId, file)
		} catch (err) {
			console.error(err)
			invalid(issues.file(m.place_file_save_failed()))
		}
		if (!published) invalid(issues.file(m.place_file_invalid()))
		return { success: m.place_data_saved() }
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
		if (limit) invalid(limit)
		try {
			await requestRender(getRequestEvent().fetch, "Place", placeId)
			return { success: m.place_thumbnail_queued() }
		} catch (err) {
			console.error("Failed to rerender place thumbnail", placeId, err)
			invalid(issues(m.place_thumbnail_failed()))
		}
	}
)
