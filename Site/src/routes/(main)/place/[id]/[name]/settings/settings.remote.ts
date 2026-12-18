import fs from "node:fs"
import { rename, rm } from "node:fs/promises"
import { error } from "@sveltejs/kit"
import { type } from "arktype"
import sharp from "sharp"
import {
	regeneratePrivateTicket,
	regenerateServerTicket,
	serveTicket,
	setPlacePrivacy,
	updatePlaceNetwork,
	updatePlaceText,
} from "#lib/server/db/places.ts"
import filter from "#lib/server/filter.ts"
import { formFile } from "#lib/server/formFile.ts"
import { readSafeImageBuffer } from "#lib/server/imagePixels.ts"
import { closeGameserver } from "#lib/server/orbiter.ts"
import { ownedPlace } from "#lib/server/ownership.ts"
import { isPlaceFile } from "#lib/server/placeFile.ts"
import { ratelimitRemote, ratelimitRemoteKey } from "#lib/server/ratelimit.ts"
import {
	idTest,
	maxPlayersTest,
	serverAddressTest,
	serverPortTest,
} from "#lib/typeTests.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"
import clientVersions from "../../../../games/create/clientVersions"

const viewSchema = type({
	"description?": "string <= 1000",
	"icon?": formFile,
	id: idTest,
	name: "string <= 100",
})
const networkSchema = type({
	clientVersion: type
		.enumerated(...clientVersions)
		.pipe.try(Number)
		.configure({ problem: "must be a valid client version" }),
	"dedicated?": "boolean",
	id: idTest,
	maxPlayers: maxPlayersTest,
	serverAddress: serverAddressTest.optional(),
	serverPort: serverPortTest.optional(),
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

export const viewForm: ClientForm<typeof viewSchema.inferIn> = form(
	viewSchema,
	async ({ id, name, icon, description }, issues) => {
		const { placeId } = await ownedPlace(
			id,
			"You do not have permission to update this page."
		)

		// An empty name would leave the place with no page URL to open
		const nname = name.trim()
		if (!nname) return issues.name("Place must have a name")

		if (icon && icon.size > 0) {
			if (icon.size > 1e6)
				return issues.icon("Icon must be less than 1MB in size")

			if (!fs.existsSync("../data/icons"))
				fs.mkdirSync("../data/icons", { recursive: true })
			try {
				await sharp(await readSafeImageBuffer(icon))
					.resize(270, 270)
					.avif({ effort: 9 })
					.toFile(`../data/icons/${placeId}.avif`)
			} catch (err) {
				console.error(`Failed to save icon for place ${placeId}`, err)
				return issues.icon("Icon failed to save")
			}
		}

		await updatePlaceText(placeId, filter(nname), filter(description || ""))
		return { success: "View settings updated successfully!" }
	}
)

export const ticketForm: ClientForm<
	typeof ticketSchema.inferIn,
	{ serverTicket: string; success: string }
> = form(ticketSchema, async ({ id }) => {
	const { placeId: ticketPlaceId } = await ownedPlace(
		id,
		"You do not have permission to update this page."
	)

	await regenerateServerTicket(ticketPlaceId)
	// Returned so the page can show the new ticket without reloading
	const serverTicket = await serveTicket(ticketPlaceId)
	if (!serverTicket) error(500, "Failed to read the new server ticket")
	return { serverTicket, success: "Regenerated!" }
})

export const networkForm: ClientForm<typeof networkSchema.inferIn> = form(
	networkSchema,
	async ({
		id,
		clientVersion,
		dedicated,
		maxPlayers,
		serverAddress,
		serverPort,
	}) => {
		const { placeId } = await ownedPlace(
			id,
			"You do not have permission to update this page."
		)

		await updatePlaceNetwork(placeId, {
			clientVersion,
			dedicated: Boolean(dedicated),
			maxPlayers,
			// The address fields are disabled while dedicated, so they aren't submitted and must keep their values
			...(serverAddress === undefined ? {} : { serverAddress }),
			...(serverPort === undefined ? {} : { serverPort }),
		})

		// engine / port settings changed, so any running server for this place is now invalid (wrong 2013/2016 flow, wrong bind port etc.) - shut it down
		const { fetch: f } = getRequestEvent()
		const res = await closeGameserver(f, placeId)
		if (!res.ok)
			console.error(
				"Failed to close active server for place",
				placeId,
				res.msg
			)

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

		const { getClientAddress } = getRequestEvent()
		const addressLimit = ratelimitRemote(
			issues,
			"placeUpload",
			getClientAddress,
			3600,
			60
		)
		if (addressLimit) return addressLimit
		const userLimit = ratelimitRemoteKey(
			issues,
			"placeUploadUser",
			user.id,
			3600,
			20
		)
		if (userLimit) return userLimit

		if (file.size === 0) return issues.file("You must upload a place file")
		if (file.size > 100e6)
			return issues.file("File must be less than 100MB in size")
		if (!(await isPlaceFile(file)))
			return issues.file(
				"File must be a Roblox place file (XML or binary)"
			)

		if (!fs.existsSync("../data/places"))
			fs.mkdirSync("../data/places", { recursive: true })
		// written whole to a temporary file first, so a server starting mid-upload never reads a half-written place
		const path = `../data/places/${dataPlaceId}`
		const temp = `${path}.${crypto.randomUUID()}.tmp`
		try {
			await Bun.write(temp, file)
			await rename(temp, path)
		} catch (err) {
			console.error(err)
			await rm(temp, { force: true })
			return issues.file("Failed to save place file")
		}
		return { success: "Place data updated successfully!" }
	}
)
