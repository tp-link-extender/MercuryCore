<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import Select from "#components/forms/Select.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import NoScript from "#components/NoScript.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import YesScript from "#components/YesScript.svelte"
	import fade from "#lib/fade.ts"
	import { moderationActionLabel } from "#lib/optionLabels.ts"
	import { m } from "#lib/paraglide/messages.js"
	import { formData } from "./moderation.remote.js"
	import moderationOptions from "./moderationOptions"

	const { data } = $props()

	const tomorrow = new Date(Date.now() + 86400e3).toISOString().slice(0, 10)

	let tabData = $state(
		untrack(() => TabData(data.url, ["User moderation"], ["fa-gavel"]))
	)
</script>

<AdminHeading siteName={data.siteName} title={m.admin_user_moderation()} />

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<Form
			{formData}
			submit={formData.fields.action.value() === "Termination" // 5:53 am and im bored as shit
				? `<fa fa-explosion></fa> ${m.admin_nuke()}`
				: formData.fields.action.value() === "Unban"
					? `<fa fa-unlock></fa> ${m.admin_unban()}`
					: `<fa fa-hammer-crash></fa> ${m.admin_moderate()}`}>
			<Input
				{formData}
				name="username"
				label={m.login_username()}
				defaultValue={data.report?.reportee} />
			<Select
				{formData}
				options={moderationOptions}
				labelFor={moderationActionLabel}
				name="action"
				label={m.admin_action()} />
			<!-- Without JavaScript the date is always shown, and the server rejects a ban without one -->
			<NoScript>
				<Input
					{formData}
					name="banDate"
					label={m.admin_ban_until()}
					type="date"
					min={tomorrow} />
			</NoScript>
			<YesScript>
				{#if formData.fields.action.value() === "Ban"}
					<div transition:fade>
						<Input
							{formData}
							name="banDate"
							label={m.admin_ban_until()}
							type="date"
							min={tomorrow}
							required />
					</div>
				{/if}
			</YesScript>
			<Textarea
				{formData}
				name="reason"
				label={m.admin_reason()}
				defaultValue={data.report?.note} />
		</Form>
	</Tab>
</SidebarShell>
