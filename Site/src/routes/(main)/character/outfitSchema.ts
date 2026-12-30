import { type } from "arktype"

export const outfitSchema = type({
	action: '"save" | "rename" | "replace" | "delete" | "wear" | "clear"',
	"id?": "string",
	"name?": "string",
})
