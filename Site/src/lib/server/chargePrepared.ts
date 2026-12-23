import type { Outcome } from "economy/api"

/**
 * Charges for something only once everything that can fail has been prepared, so a failure never costs the user anything.
 * @param charge Must report "unknown" when the charge may have gone through. The prepared records are then kept, as the user may have paid for them.
 * @param discard Removes what was prepared. Only called if the user was definitely not charged.
 */
export async function chargePrepared(
	prepare: () => Promise<unknown>,
	charge: () => Promise<Outcome>,
	discard: () => Promise<unknown>
): Promise<Outcome> {
	let outcome: Outcome = "rejected"
	try {
		await prepare()
		outcome = "unknown"
		outcome = await charge()
		return outcome
	} finally {
		if (outcome === "rejected")
			try {
				await discard()
			} catch (error) {
				console.error("Failed to discard an uncharged creation", error)
			}
	}
}
