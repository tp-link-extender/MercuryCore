import type { Scored } from "#lib/like2.ts"

export interface Comment extends Scored {
	author: BasicUser
	comments: Comment[]
	content: {
		text: string
		updated: Date
	}[]
	created: Date
	id: string
	info?:
		| {
				type: "forum"
				category: string
				post: string
		  }
		| {
				type: "asset"
				asset: string
				slug: string
		  }
	parentId: string
	pinned: boolean
	type: string[]
	visibility: string
}

export function visibleCommentCount(comments: readonly Comment[]): number {
	let count = 0
	for (const comment of comments) {
		if (!comment.author) continue
		if (comment.visibility === "Visible") count++
		count += visibleCommentCount(comment.comments)
	}
	return count
}
