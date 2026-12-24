import { invalid, redirect } from "@sveltejs/kit"
import { type } from "arktype"
import { balance, createGroupAt, prices } from "economy/api"
import { Group, User } from "economy/types"
import { m } from "#lib/paraglide/messages.js"
import { authorise } from "#lib/server/auth.ts"
import { chargePrepared } from "#lib/server/chargePrepared.ts"
import { createGroupRecord, discardGroupRecord } from "#lib/server/db/groups.ts"
import { findWhere } from "#lib/server/db/records.ts"
import exclude from "#lib/server/exclude.ts"
import filter from "#lib/server/filter.ts"
import { Record } from "#lib/server/surreal.ts"
import type { ClientForm } from "#lib/validate.ts"
import { form, getRequestEvent } from "$app/server"

const schema = type({
	name: "3 <= string <= 40",
})

const errors: { [_: string]: () => string } = Object.freeze({
	changed: () => m.social_group_name_changed(),
	create: () => Buffer.from("ZHVtYiBuKiBkZXRlY3RlZA==", "base64").toString(),
	wisely: () => m.social_group_name_wisely(),
})

export const formData: ClientForm<typeof schema.infer> = form(
	schema,
	async ({ name: untrimmed }, issues) => {
		exclude("Groups")
		const { fetch: f, locals } = getRequestEvent()
		const { user } = await authorise(locals)

		// Surrounding spaces would let a name look like an existing one, or pass the length check with fewer characters
		const name = filter(untrimmed.trim())
		if (name.length < 3) invalid(issues.name(m.social_group_name_short()))

		const lowercaseName = name.toLowerCase()
		if (Object.hasOwn(errors, lowercaseName))
			invalid(issues.name(errors[lowercaseName]()))

		const foundGroup = await findWhere(
			"group",
			"string::lowercase(name) = $lowercaseName",
			{ lowercaseName }
		)
		if (foundGroup) invalid(issues.name(m.social_group_exists()))

		const u = new User(user.id)
		// Avoid preparing a group which the creator can't afford, or while the Economy is unavailable
		const [funds, fees] = await Promise.all([balance(f, u), prices(f)])
		if (!funds.ok || !fees.ok)
			invalid(issues(m.economy_balance_unavailable()))
		if (funds.value < fees.value.groupPrice)
			invalid(issues(m.group_insufficient_funds()))

		// The ledger and the database record share the group's ID, so ownership can be resolved from the ledger. The Economy expects 20 lowercase letters and digits.
		const groupId = crypto.randomUUID().replaceAll("-", "").slice(0, 20)
		const outcome = await chargePrepared(
			() => createGroupRecord(groupId, name, Record("user", user.id)),
			() => createGroupAt(f, u, new Group(groupId)),
			() => discardGroupRecord(groupId)
		)
		if (outcome === "rejected")
			invalid(issues(m.social_group_create_failed()))
		if (outcome === "unknown") {
			console.error("Group payment not confirmed", groupId)
			invalid(issues(m.economy_creation_unconfirmed()))
		}

		redirect(302, `/groups/${groupId}`)
	}
)
