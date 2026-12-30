export const avatarModelUrl = (username: string, version: string): string =>
	`/api/avatar/${encodeURIComponent(username)}/model?v=${encodeURIComponent(version)}`

// Faces, T-Shirts, Shirts, Pants + body parts; only one of each of these types can be worn
export const oneEquippable = Object.freeze([
	2, 11, 12, 18, 25, 26, 27, 28, 29, 30, 31,
])
// everything that can appear in the character tabs (Hats, Heads and Gear accumulate)
export const allowedTypes = Object.freeze(
	oneEquippable.concat([8, 17, 19, 32]) // + Hat, Head, Gear, Package
)
// items inside a package that can be worn (which is everything except packages themselves)
export const packageWearable = Object.freeze(allowedTypes.filter(t => t !== 32))
export const bodyParts = Object.freeze([
	"Head",
	"LeftArm",
	"LeftLeg",
	"RightArm",
	"RightLeg",
	"Torso",
] as const)

export type BodyPart = (typeof bodyParts)[number]
export const isBodyPart = (part: string): part is BodyPart =>
	bodyParts.some(bodyPart => bodyPart === part)
