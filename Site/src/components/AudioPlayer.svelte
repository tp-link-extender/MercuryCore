<script lang="ts">
	const {
		id,
		name,
		version,
	}: {
		id: number
		name: string
		version?: string
	} = $props()
</script>

<audio
	class="w-full"
	aria-label={name}
	controls
	preload="none"
	src="/api/audio/{id}{version ? `?version=${encodeURIComponent(version)}` : ""}"></audio>
