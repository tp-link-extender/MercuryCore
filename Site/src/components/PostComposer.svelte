<script lang="ts" generics="T extends RemoteFormInput">
	import Form from "#components/forms/Form.svelte"
	import Input from "#components/forms/Input.svelte"
	import User from "#components/User.svelte"
	import { m } from "#lib/paraglide/messages.js"
	import type { ClientForm, ExtractId } from "#lib/validate.ts"

	const { formData, user, name, label, placeholder, comment = false }: {
		formData: Omit<ClientForm<T>, "for">
		user: BasicUser
		name: ExtractId<T> & string
		label: string
		placeholder: string
		comment?: boolean
	} = $props()
</script>

<div class={["composer", { comment }]}>
	<Form {formData} inline submit="">
		<User {user} image size="var(--avatar)" />
		<Input {formData} inline {name} required maxlength={1000} aria-label={label} {placeholder} />
		{#if comment}
			<button class="btn btn-secondary" disabled={!!formData.pending}>
				{formData.pending ? m.common_working() : m.comment_comment()}
			</button>
		{/if}
		<button class="btn btn-primary" disabled={!!formData.pending}>
			<fa class="fa-paper-plane-top" aria-hidden="true"></fa>
			{formData.pending ? m.common_working() : m.social_post()}
		</button>
	</Form>
</div>

<style>
	.composer {
		--avatar: 2.45rem;
		padding: 15px 17px;
		background: var(--accent);
		border-radius: var(--rounding-md);
	}
	.composer :global(fieldset) { gap: 12px; align-items: center; }
	.composer :global(fieldset > div) { min-width: 0; }
	.composer :global(input) {
		width: 100%;
		padding: 10px 13px;
		border-radius: var(--rounding);
		border: 1px solid #302f35;
		background: var(--background);
		color: var(--light-text);
		font-size: 15px;
	}
	.composer :global(input::placeholder) { color: var(--muted); }
	.composer button.btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		font-weight: 550;
		font-size: 14px;
		border-radius: var(--rounding);
	}
	.composer button.btn-secondary { border-left-width: 1px; }
	.composer button.btn-primary { background: #702be1; padding: 0 18px; min-height: 41px; border-radius: var(--rounding); }
	.composer button.btn-primary:hover { background: #803def; }
	@media (min-width: 768px) {
		.comment { padding: 13px; background: #1b1a1f; }
		.comment .btn.btn-primary { display: none; }
	}
	@media (max-width: 767px) {
		.comment .btn.btn-secondary { display: none; }
	}
	@media (max-width: 1023px) {
		.composer { --avatar: 2.1rem; padding: 10px; }
		.composer :global(fieldset) { gap: 8px; }
		.composer :global(input) { font-size: 16px; padding: 9px; }
		.composer button.btn { min-height: 38px; padding-inline: 12px; font-size: 13px; }
	}
</style>
