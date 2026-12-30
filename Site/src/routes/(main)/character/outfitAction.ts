export type OutfitAction = "save" | "rename" | "replace" | "delete"

export function outfitAction(action: OutfitAction, name: string, id?: string) {
	if (action === "save") return { action, name }
	if (!id) throw new Error("No outfit selected")
	return { action, id, name }
}
