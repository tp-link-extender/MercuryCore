import type { RemoteForm } from "$app/server"

/** Anything that can be liked, with whichever counts it shows. */
export interface Likeable {
	dislikeCount?: number
	dislikes: boolean
	likeCount?: number
	likes: boolean
	score?: number
}

export interface Scored extends Likeable {
	score: number
}

function undislike(t: Likeable) {
	if (!t.dislikes) return
	if (t.score != null) t.score++
	if (t.dislikeCount != null) t.dislikeCount--
	t.dislikes = false
}
function unlike(t: Likeable) {
	if (!t.likes) return
	if (t.score != null) t.score--
	if (t.likeCount != null) t.likeCount--
	t.likes = false
}

/** Likes as a percentage of all votes. NaN when there are no votes. */
export const likePercentage = (likes: number, dislikes: number): number =>
	(likes / (likes + dislikes)) * 100

export const likeFns: { [_: string]: (t: Likeable) => void } = Object.freeze({
	dislike: t => {
		if (t.dislikes) return
		unlike(t)
		if (t.score != null) t.score--
		if (t.dislikeCount != null) t.dislikeCount++
		t.dislikes = true
	},
	like: t => {
		if (t.likes) return
		undislike(t)
		if (t.score != null) t.score++
		if (t.likeCount != null) t.likeCount++
		t.likes = true
	},
	undislike,
	unlike,
})

/**
 * Shows a vote before the server has replied, and shows the saved one again if it fails.
 * @param t What is shown now, which is left as it is.
 * @param action The action the form is sending.
 * @param show Shows a changed copy, or the saved votes when called without one.
 * @param submit Sends the form. When it succeeds, the page's data is refreshed.
 */
export async function vote<T extends Likeable>(
	t: T,
	action: unknown,
	show: (t?: T) => void,
	submit: () => Promise<boolean>
): Promise<void> {
	const voted = { ...t }
	if (typeof action === "string" && action in likeFns) likeFns[action](voted)
	show(voted)
	try {
		if (!(await submit())) show()
	} catch (err) {
		console.error("Failed to save vote", err)
		show()
	}
}

// A type alias rather than an interface: the forms on the pages infer object literal types, which only assign to LikeForm when this is one too
// oxlint-disable-next-line typescript/consistent-type-definitions
type Data = {
	action: "like" | "unlike" | "dislike" | "undislike"
	id: string
}

export type LikeForm = RemoteForm<Data, void>
