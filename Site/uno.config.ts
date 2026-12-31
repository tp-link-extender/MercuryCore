import { presetTagify } from "@unocss/preset-tagify"
import transformerDirectives from "@unocss/transformer-directives"
import transformerVariantGroup from "@unocss/transformer-variant-group"
import { defineConfig, toEscapedSelector as e, presetAttributify } from "unocss"
import presetWind3 from "unocss/preset-wind3"
import faIcons from "./src/icons.json"

const fa: { [_: string]: string | undefined } = faIcons

export default defineConfig({
	// Plain .ts files are not in the default extraction pipeline, so icon names in .ts data files (for example permissionLevels.ts, whose values are rendered as fa-* classes) would otherwise be missed. Scan them from disk as well, and admit .ts to the pipeline (filesystem extraction is gated by it). This replaces the default include pattern, extended with .ts/.js.
	content: {
		filesystem: ["src/**/*.ts"],
		pipeline: {
			include: [
				/\.(vue|svelte|[jt]sx?|mdx?|astro|elm|php|phtml|marko|html)($|\?)/,
			],
		},
	},
	presets: [presetTagify(), presetAttributify(), presetWind3()],
	rules: [
		[
			/^fa-([a-zA-Z0-9-]+)$/,
			([, c], { rawSelector }) =>
				fa[c]
					? `${e(rawSelector)}:before{content:"\\${fa[c]}"!important}`
					: "",
		],
	],
	theme: {
		borderRadius: {
			1: "var(--rounding-sm)",
			2: "var(--rounding-md)",
			3: "var(--rounding-lg)",
			4: "var(--rounding-xl)",
			DEFAULT: "var(--rounding-sm)",
			xl: "var(--rounding-lg)",
		},
	},
	transformers: [transformerDirectives(), transformerVariantGroup()],
})
