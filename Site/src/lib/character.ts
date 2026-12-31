export const avatarModelUrl = (username: string, version: string): string =>
	`/api/avatar/${encodeURIComponent(username)}/model?v=${encodeURIComponent(version)}`

// Only 1 item of each clothing, face, or body part type can be worn.
export const oneEquippable = Object.freeze([
	2, 11, 12, 17, 18, 25, 26, 27, 28, 29, 30, 31,
])
// Everything that can appear in the character tabs, including hats, gear, and packages.
export const allowedTypes = Object.freeze(oneEquippable.concat([8, 19, 32]))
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
