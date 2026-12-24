// biome-ignore-all lint/suspicious/noExplicitAny: form components are schema-agnostic, so their fields can't be typed ahead of use

// Types for the remote form functions used across the Site

import type { ValidationError } from "@sveltejs/kit"
import type { HTMLInputAttributes } from "svelte/elements"
import type { RemoteForm, RemoteFormInput } from "$app/server"

type Issue = ValidationError["issues"][number]

export type Issues = (message: string) => Issue

export type ClientForm<
	T extends RemoteFormInput,
	Success extends { success: string } = { success: string },
> = RemoteForm<T, Issue | Success | undefined>

export type ExtractId<Input> = Input extends { id: infer Id }
	? Id extends string | number
		? Id
		: string | number
	: string | number

// A form's result is its success message, a validation issue, or nothing, so only read success from a result that has one
export const successOf = (result: unknown): string | undefined =>
	typeof result === "object" &&
	result !== null &&
	"success" in result &&
	typeof result.success === "string"
		? result.success
		: undefined

// A handler can report a failure by returning an issue, which arrives as the result rather than in `fields`
export const failureOf = (result: unknown): string | undefined =>
	typeof result === "object" &&
	result !== null &&
	"message" in result &&
	typeof result.message === "string"
		? result.message
		: undefined

// A schema message names the field by its key and adds the value that failed, such as "_cpassword must be at least length 16 (was 2)". The key can be nested, like "children[0].name"
const schemaMessage = /^(?:([a-z_$][\w$.[\]]*) )?(must .+?)(?: \(was (.*)\))?$/

// Schema wording that reads better as a plain sentence, matched against the constraint after the field name
const plainConstraints: readonly [RegExp, string][] = [
	[/^must be at least length (\d+)$/, "must be at least $1 characters"],
	[/^must be at most length (\d+)$/, "must be at most $1 characters"],
	[/^must be exactly length (\d+)$/, "must be exactly $1 characters"],
	[/^must be non-negative$/, "must be 0 or more"],
	[/^must be non-positive$/, "must be 0 or less"],
	[/^must be an integer$/, "must be a whole number"],
	[/^must be an email address$/, "must be a valid email address"],
	[/^must be a Blob instance$/, "must be a file"],
	[
		/^must be only letters and digits 0-9$/,
		"must only contain letters and digits",
	],
]

const capitalise = (text: string): string =>
	text.charAt(0).toUpperCase() + text.slice(1)

// A field key such as "serverPort" or "bannerBody", read as words for a field that has no label
const readableKey = (key: string): string =>
	capitalise(
		key
			.replace(/^_+/, "")
			.replaceAll(/([a-z\d])([A-Z])/g, "$1 $2")
			.replaceAll(/[_.[\]]+/g, " ")
			.trim()
			.toLowerCase()
	)

const plainPhrase = (phrase: string): string => {
	for (const [pattern, replacement] of plainConstraints)
		if (pattern.test(phrase)) return phrase.replace(pattern, replacement)
	return phrase
}

/**
 * Turns a schema message into a plain sentence about the field, named by its label, or by its key when it has none. Messages that are not schema messages are returned unchanged.
 * @param message The message from the schema or form handler, such as "_cpassword must be at least length 16 (was 2)".
 * @param label The field's label, such as "Confirm password".
 * @returns A sentence such as "Confirm password must be at least 16 characters".
 */
export const plainMessage = (message: string, label = ""): string => {
	const match = schemaMessage.exec(message)
	if (!match) return message

	const [, key, phrase, was] = match
	const name = label.trim() || (key ? readableKey(key) : "")
	const rest =
		was === "missing" ||
		was === "undefined" ||
		phrase === "must be non-empty"
			? "is required"
			: plainPhrase(phrase)

	return name ? `${name} ${rest}` : capitalise(rest)
}

/**
 * Turns the schema messages of a field's issues into plain sentences. See plainMessage.
 * @param issues The issues of a field, or of the whole form.
 * @param label The field's label, used to name the field in each message.
 */
export const plainIssues = (
	issues: readonly Issue[] | undefined,
	label = ""
): { message: string }[] =>
	(issues ?? []).map(issue => ({
		message: plainMessage(issue.message, label),
	}))

// Svelte allows null in input attributes, which the input elements reject
export type InputAttributes = {
	[K in keyof Omit<HTMLInputAttributes, "children" | "size">]?: Exclude<
		HTMLInputAttributes[K],
		null
	>
}
