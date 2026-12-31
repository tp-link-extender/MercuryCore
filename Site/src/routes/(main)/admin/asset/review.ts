import { invalidateAll } from "$app/navigation"

interface ReviewForm {
	fields: { allIssues(): { message: string }[] | undefined }
	submit(): PromiseLike<boolean>
}

/** Submits a review decision, and refreshes the queue if it was rejected. */
export const review =
	(onissue: (message?: string) => void) =>
	async ({ fields, submit }: ReviewForm): Promise<void> => {
		onissue()
		if (await submit()) return
		// Keep the issue visible even when refreshing removes this card.
		onissue(fields.allIssues()?.[0]?.message)
		await invalidateAll()
	}
