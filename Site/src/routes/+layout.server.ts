import { balanceWithStipend } from "economy/api"
import { User } from "economy/types"
import { balanceDependency } from "#lib/balance.ts"
import config from "#lib/server/config.ts"
import { activeBanners } from "#lib/server/db/banners.ts"
import { notificationSummary } from "#lib/server/db/notifications.ts"
import { requestCountOf } from "#lib/server/db/social.ts"
import { Record } from "#lib/server/surreal.ts"
import type { LayoutServerLoadEvent } from "./$types"

let warnedMissingStipendTime = false

export async function load({
	depends,
	fetch: f,
	locals,
	url,
}: LayoutServerLoadEvent) {
	const { user } = locals
	// No authorise() function call, as we don't want to redirect to login page if not logged in

	depends(balanceDependency)
	const [banners, notifications, userBalance, friendRequestCount] =
		await Promise.all([
			activeBanners(),
			user
				? notificationSummary(Record("user", user.id))
				: { notification: undefined, unreadNotificationCount: 0 },
			user ? balanceWithStipend(f, new User(user.id)) : undefined,
			user
				? requestCountOf(
						Record("user", user.id),
						user.permissionLevel >= 3
					)
				: 0,
		])
	if (
		userBalance?.ok &&
		userBalance.value.nextStipendAt === undefined &&
		!warnedMissingStipendTime
	) {
		warnedMissingStipendTime = true
		console.warn(
			"The Economy balance response omitted a valid X-Next-Stipend-At header. Check that the Economy service has been rebuilt and restarted."
		)
	}
	return {
		banners,
		currencySymbol: config.CurrencySymbol,
		domain: config.Domain,
		friendRequestCount,
		longTagline: config.Branding.LongTagline,
		nextStipendAt: userBalance?.ok
			? userBalance.value.nextStipendAt
			: undefined,
		...notifications,
		pages: config.Pages,
		siteName: config.Name,
		tagline: config.Branding.Tagline,
		// event.url, not request.url: data requests for client-side navigations end in __data.json and carry x-sveltekit-invalidated, which would end up in the links built from this
		url: url.href,
		user,
		userBalance: userBalance?.ok ? userBalance.value.balance : undefined,
	}
}
