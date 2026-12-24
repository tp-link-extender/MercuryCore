<script lang="ts">
	import type { ClassValue } from "svelte/elements"

	// The year colours used by the revival archive: github.com/tp-link-extender/revival-archive
	const colours: { [_: string]: string } = Object.freeze({
		2007: "bg-amber-300 text-black",
		2008: "bg-fuchsia-500 text-black",
		2009: "bg-rose-400 text-black",
		2010: "bg-red-600 text-white",
		2011: "bg-orange-500 text-black",
		2012: "bg-yellow-500 text-black",
		2013: "bg-lime-500 text-black",
		2014: "bg-emerald-600 text-black",
		2015: "bg-cyan-600 text-black",
		2016: "bg-blue-600 text-white",
		2017: "bg-indigo-600 text-white",
		2018: "bg-violet-400 text-black",
		2019: "bg-purple-600 text-white",
		2020: "bg-slate-600 text-white",
	})

	const {
		version,
		class: class_
	}: {
		version: number | string
		class?: ClassValue
	} = $props()
</script>

<small class={["rounded-2 p-2 py-1", colours[version] ?? "bg-purple-600 text-white", class_]}>
	{version}
</small>
