<script lang="ts">
	import NotificationLink from "#components/NotificationLink.svelte"
	import Time from "#components/Time.svelte"
	import User from "#components/User.svelte"
	import { notificationNotes } from "#lib/notifications.ts"
	import { m } from "#lib/paraglide/messages.js"
	import type { PageData } from "./$types"

	let { notification, action, form, selected = $bindable() }: {
		notification: PageData["notificationItems"][number]
		/** Where opening the notification is posted to. */
		action: string
		/** The id of the form that the checkbox belongs to. */
		form: string
		selected: string[]
	} = $props()
</script>

<div class={["card notification-card min-h-14 items-stretch overflow-hidden transition-colors duration-300", { "bg-darker": notification.read }]}>
	<!-- The whole left end of the row selects the notification, not only the checkbox -->
	<label class="flex shrink-0 cursor-pointer items-start px-3 pt-7 hover:bg-white/5">
		<input
			type="checkbox"
			name="notification"
			{form}
			value={notification.id}
			bind:group={selected}
			aria-label={m.account_select_notification({ note: notification.note })}
			class="shrink-0" />
	</label>
	<div class="flex min-w-0 flex-1 flex-col gap-2 py-4 pr-4 pl-2">
		<div class="flex items-center gap-3">
			<!-- the padding and matching negative margin enlarge what can be clicked without moving anything -->
			<User user={notification.sender} size="2.5rem" bg="background" class="shrink-0 -my-2 -ml-2 py-2 pl-2" />
			<div class="min-w-0 flex-1 break-words font-bold">
				{notificationNotes[notification.type]?.() ?? notification.type}
			</div>
			<Time date={notification.created} class="grey-text text-sm shrink-0" />
			<span class={["size-2 shrink-0 rounded-full bg-violet-500 transition-opacity duration-300", { "opacity-0": notification.read }]}></span>
		</div>
		<div class="min-w-0 break-words">
			<NotificationLink
				{notification}
				{action}
				class="light-text break-words underline" />
		</div>
	</div>
</div>

<style>
	.notification-card {
		flex-direction: row;
	}
</style>
