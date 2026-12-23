import { escapeXml } from "#lib/server/xmlTemplate.ts"

/** Studio deserialises a model stream. Keep media references as asset IDs in the saved place. */
export function toolboxInstance(
	kind: "Sound" | "Decal" | "Mesh" | "Script",
	name: string,
	value: string
): string {
	const title = `<string name="Name">${escapeXml(name)}</string>`
	const content = (key: string): string =>
		'<Content name="' +
		key +
		'"><url>' +
		escapeXml(value) +
		"</url></Content>"
	const item = (type: string, properties: string, child = ""): string =>
		'<Item class="' +
		type +
		'" referent="' +
		(child ? "RBX1" : "RBX0") +
		'"><Properties>' +
		properties +
		"</Properties>" +
		child +
		"</Item>"
	let root: string
	switch (kind) {
		case "Sound":
			root = item(kind, title + content("SoundId"))
			break
		case "Decal":
			root = item(
				kind,
				`${title + content("Texture")}<token name="Face">5</token>`
			)
			break
		case "Mesh":
			root = item(
				"Part",
				title,
				item(
					"SpecialMesh",
					`<token name="MeshType">5</token>${content("MeshId")}`
				)
			)
			break
		case "Script":
			root = item(
				kind,
				title +
					'<bool name="Disabled">true</bool><ProtectedString name="Source">' +
					escapeXml(value) +
					"</ProtectedString>"
			)
			break
	}
	return (
		'<roblox version="4"><External>null</External><External>nil</External>' +
		root +
		"</roblox>"
	)
}
