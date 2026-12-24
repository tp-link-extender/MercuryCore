<script lang="ts">
	import { untrack } from "svelte"
	import AdminHeading from "#components/AdminHeading.svelte"
	import Form from "#components/forms/Form.svelte"
	import FormResult from "#components/forms/FormResult.svelte"
	import Input from "#components/forms/Input.svelte"
	import Textarea from "#components/forms/Textarea.svelte"
	import SidebarShell from "#components/SidebarShell.svelte"
	import Tab from "#components/Tab.svelte"
	import TabData from "#components/TabData.ts"
	import User from "#components/User.svelte"
	import {
		bodyForm,
		deleteForm,
		formData,
		textLightForm,
		visibilityForm,
	} from "./banners.remote.js"

	const { data } = $props()

	let tabData = $state(
		untrack(() =>
			TabData(
				data.url,
				["Create banner", "Banner list"],
				["fa-plus", "fa-list"]
			)
		)
	)
</script>

<AdminHeading siteName={data.siteName} title="Banners" />

<SidebarShell bind:tabData>
	<Tab bind:tabData>
		<Form {formData} submit="<fa fa-plus></fa> Create">
			<Textarea
				{formData}
				name="bannerText"
				label="Banner text"
				placeholder="3-100 characters" />
			<Input
				{formData}
				name="bannerColour"
				label="Banner colour"
				type="color" />
			<Input
				{formData}
				name="bannerTextLight"
				label="Light text"
				type="checkbox"
				defaultValue={true} />
		</Form>
	</Tab>

	<Tab bind:tabData>
		<div class="overflow-x-auto">
			<table class="w-full light-text">
				<thead>
					<tr>
						<th scope="col">Options</th>
						<th scope="col">Active</th>
						<th scope="col">Body</th>
						<th scope="col">Colour</th>
						<th scope="col">Text colour</th>
						<th scope="col">Creator</th>
					</tr>
				</thead>
				<tbody>
					{#each data.banners as banner, num (banner.id)}
						{const remove = untrack(() => deleteForm.for(banner.id))}
						{const visibility = untrack(() => visibilityForm.for(banner.id))}
						{const textLight = untrack(() => textLightForm.for(banner.id))}
						<tr>
							<td>
								<form {...remove}>
									<button
										class="btn py-0 no-underline text-red-500">
										<fa fa-trash class="pr-1"></fa>
										Delete banner
									</button>
								</form>
								<FormResult result={remove.result} />
								<form {...visibility}>
									<input
										{...visibility.fields.action.as(
											"hidden",
											banner.active ? "hide" : "show"
										)} />
									<button
										class="btn py-0 no-underline {banner.active
											? 'text-yellow-500'
											: 'text-emerald-500'}">
										<fa
											class={banner.active
												? "fa-eye-slash"
												: "fa-eye"}>
										</fa>
										{banner.active ? "Deactivate" : "Activate"}
									</button>
								</form>
								<FormResult result={visibility.result} />
							</td>
							<td>{banner.active ? "Yes" : "No"}</td>
							<td>
								<button
									type="button"
									popovertarget={banner.id}
									class="btn btn-sm btn-tertiary">
									View body
								</button>
							</td>
							<td>
								<input
									type="color"
									value={banner.bgColour}
									disabled
									class="valid" />
							</td>
							<td class="flex items-center">
								<form {...textLight} class="px-2">
									<input
										{...textLight.fields.bannerTextLight.as(
											"checkbox"
										)}
										aria-label="Light text for banner #{num + 1}"
										checked={banner.textLight}
										onchange={e =>
											e.currentTarget.form?.requestSubmit()}
										class="valid" />
								</form>
								{banner.textLight ? "Light" : "Dark"}
								<FormResult result={textLight.result} />
							</td>
							<td>
								<User user={banner.creator} full thin bg="accent" />
							</td>
						</tr>
					{:else}
						<tr>
							<td colspan="6">
								No banners yet. Create one on the Create banner tab.
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</Tab>
</SidebarShell>

{#each data.banners as banner, num (banner.id)}
	{const body = untrack(() => bodyForm.for(banner.id))}
	<div id={banner.id} popover="auto" class="light-text p-4 pb-2 w-100">
		<h1 class="text-lg pb-2">Banner #{num + 1}</h1>

		<Form
			formData={body}
			submit="<fa fa-save></fa> Save changes">
			<Textarea
				formData={body}
				name="bannerBody"
				label="Banner text"
				rows={1}
				placeholder="3-100 characters"
				lowpad
				defaultValue={banner.body}
				class="text-{banner.textLight ? 'light' : 'dark'}"
				style="background: {banner.bgColour} !important" />
		</Form>
	</div>
{/each}

<style>
	input[type="color"] {
		height: 2.5rem;
		border-radius: var(--rounding);
	}

	td {
		height: 4.8rem;
	}
</style>
