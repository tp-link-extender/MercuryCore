<script lang="ts">
	import FormField from "#components/forms/FormField.svelte"
	import { maxAssetPrice } from "#lib/assetPrice.ts"
	import { m } from "#lib/paraglide/messages.js"

	const { price, currency, legacy, home, createUrl, model, publicationId, account }: {
		account?: number
		createUrl: string
		model?: boolean
		publicationId?: string
		price?: string
		currency: string
		legacy: boolean
		home: string
	} = $props()
</script>

<form class="create-game" action={model ? "/studio/selection/submit" : "/studio/publish/submit"} method="get">
	<FormField forId="name" label={model ? m.develop_asset_name() : m.studio_game_name()}>
		<input id="name" name="name" required minlength="3" maxlength="50" />
	</FormField>
	<FormField forId="description" label={m.studio_description()}>
		<textarea id="description" name="description" rows="5" required={!model} maxlength="1000"></textarea>
	</FormField>
	{#if model}
		{#if legacy}<input type="hidden" name="account" value={account} />{/if}
		<FormField forId="salePrice" label={m.develop_asset_price()}>
			<input id="salePrice" type="number" name="salePrice" min="0" max={maxAssetPrice} value="0" required />
		</FormField>
		<input type="hidden" name="forSale" value="false" />
		<label><input type="checkbox" name="forSale" value="true" checked /> {m.develop_asset_for_sale()}</label>
	{:else}
		<FormField forId="maxPlayers" label={m.studio_limit()}>
			<input id="maxPlayers" type="number" name="maxPlayers" min="1" max="100" value="10" required />
		</FormField>
		<label><input type="checkbox" name="privateServer" /> {m.studio_private()}</label>
	{/if}
	{#if price !== undefined}
		<input type="hidden" name="publicationId" value={publicationId ?? crypto.randomUUID()} />
		<input type="hidden" name="price" value={price} />
		<button type="submit">{model ? (legacy ? m.studio_upload_model() : m.studio_model_submit()) :
			legacy ? m.studio_create_upload({ price: currency + price }) :
			m.studio_create_publish({ price: currency + price })}</button>
	{:else}
		<p role="alert">{model ? m.studio_models_unavailable() : m.studio_price_unavailable()} <a href={createUrl}>{m.studio_retry()}</a></p>
	{/if}
	<a href={home}>{model ? m.studio_model_back() : m.studio_back()}</a>
</form>
