<script lang="ts">
	import FormField from "#components/forms/FormField.svelte"
	import { m } from "#lib/paraglide/messages.js"

	const { price, currency, legacy, home }: {
		price?: string
		currency: string
		legacy: boolean
		home: string
	} = $props()
</script>

<form class="create-game" action="/studio/publish/submit" method="get">
	<FormField forId="name" label={m.studio_game_name()}>
		<input id="name" name="name" required minlength="3" maxlength="50" />
	</FormField>
	<FormField forId="description" label={m.studio_description()}>
		<textarea id="description" name="description" rows="5" required maxlength="1000"></textarea>
	</FormField>
	<FormField forId="maxPlayers" label={m.studio_limit()}>
		<input id="maxPlayers" type="number" name="maxPlayers" min="1" max="100" value="10" required />
	</FormField>
	<label><input type="checkbox" name="privateServer" /> {m.studio_private()}</label>
	{#if price !== undefined}
		<input type="hidden" name="publicationId" value={crypto.randomUUID()} />
		<input type="hidden" name="price" value={price} />
		<button type="submit">{legacy ? m.studio_create_upload({ price: currency + price }) :
			m.studio_create_publish({ price: currency + price })}</button>
	{:else}
		<p role="alert">{m.studio_price_unavailable()} <a href={legacy ? "/studio/publish/create?studio=2013" : "/studio/publish/create"}>{m.studio_retry()}</a></p>
	{/if}
	<a href={home}>{m.studio_back()}</a>
</form>
