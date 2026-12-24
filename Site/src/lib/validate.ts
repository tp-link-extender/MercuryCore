// biome-ignore-all lint/suspicious/noExplicitAny: form components are schema-agnostic, so their fields can't be typed ahead of use

// Types for the remote form functions used across the Site

import type { ValidationError } from "@sveltejs/kit"
import type { HTMLInputAttributes } from "svelte/elements"
import { m } from "#lib/paraglide/messages.js"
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
const plainConstraints: readonly [
	RegExp,
	(name: string, count: string) => string,
][] = [
	[
		/^must be at least length (\d+)$/,
		(name, count) => m.lib_validate_min_length({ count, name }),
	],
	[
		/^must be at most length (\d+)$/,
		(name, count) => m.lib_validate_max_length({ count, name }),
	],
	[
		/^must be exactly length (\d+)$/,
		(name, count) => m.lib_validate_exact_length({ count, name }),
	],
	[
		/^must be at least (\d+)$/,
		(name, count) => m.lib_validate_min({ count, name }),
	],
	[
		/^must be at most (\d+)$/,
		(name, count) => m.lib_validate_max({ count, name }),
	],
	[/^must be non-negative$/, name => m.lib_validate_non_negative({ name })],
	[/^must be non-positive$/, name => m.lib_validate_non_positive({ name })],
	[/^must be an integer$/, name => m.lib_validate_integer({ name })],
	[/^must be a number$/, name => m.lib_validate_number({ name })],
	[/^must be a string$/, name => m.lib_validate_string({ name })],
	[/^must be an email address$/, name => m.lib_validate_email({ name })],
	[/^must be a Blob instance$/, name => m.lib_validate_file({ name })],
	[
		/^must be only letters and digits 0-9$/,
		name => m.lib_validate_letters_digits({ name }),
	],
	[
		/^must contain only alphanumeric characters or underscores$/,
		name => m.lib_validate_alphanumeric({ name }),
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

const plainSentence = (name: string, phrase: string): string => {
	for (const [pattern, message] of plainConstraints) {
		const match = pattern.exec(phrase)
		if (match) return message(name, match[1] ?? "")
	}
	return `${name} ${phrase}`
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
	const sentence =
		was === "missing" ||
		was === "undefined" ||
		phrase === "must be non-empty"
			? m.lib_validate_required({ name })
			: plainSentence(name, phrase)

	// A message with no field name leaves a space where the name would be
	return name ? sentence : capitalise(sentence.trim())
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
