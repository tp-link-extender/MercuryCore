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
	import { formData } from "./moderation.remote.js"
	import moderationOptions from "./moderationOptions"

	const { data } = $props()

	const tomorrow = new Date(Date.now() + 86400e3).toISOString().slice(0, 10)

	let tabData = $state(
		untrack(() => TabData(data.url, ["User moderation"], ["fa-gavel"]))
	)
</script>

<AdminHeading siteName={data.siteName} title="User moderation" />

<SidebarShell bind:tabData class="max-w-280">
	<Tab bind:tabData>
		<Form
			{formData}
			submit={formData.fields.action.value() === "Termination" // 5:53 am and im bored as shit
				? "<fa fa-explosion></fa> Nuke from orbit"
				: formData.fields.action.value() === "Unban"
					? "<fa fa-unlock></fa> Unban"
					: "<fa fa-hammer-crash></fa> Moderate"}>
			<Input
				{formData}
				name="username"
				label="Username"
				defaultValue={data.report?.reportee} />
			<Select
				{formData}
				options={moderationOptions}
				name="action"
				label="Action" />
			<!-- Without JavaScript the date is always shown, and the server rejects a ban without one -->
			<NoScript>
				<Input
					{formData}
					name="banDate"
					label="Ban until"
					type="date"
					min={tomorrow} />
			</NoScript>
			<YesScript>
				{#if formData.fields.action.value() === "Ban"}
					<div transition:fade>
						<Input
							{formData}
							name="banDate"
							label="Ban until"
							type="date"
							min={tomorrow}
							required />
					</div>
				{/if}
			</YesScript>
			<Textarea
				{formData}
				name="reason"
				label="Reason"
				defaultValue={data.report?.note} />
		</Form>
	</Tab>
</SidebarShell>
