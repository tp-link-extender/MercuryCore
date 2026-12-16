import { paraglideVitePlugin } from "@inlang/paraglide-js"
import adapter from "@sveltejs/adapter-bun"
import { sveltekit } from "@sveltejs/kit/vite"
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte"
import extractorSvelte from "@unocss/extractor-svelte"
import UnoCSS from "unocss/vite"
import { defineConfig, type PluginOption } from "vite"
import devtoolsJson from "vite-plugin-devtools-json"

// UnoCSS scans index.html for classes, but SvelteKit generates its own HTML and warns that the hook is unsupported, so drop it
const withoutIndexHtml = (plugins: PluginOption[]): PluginOption[] =>
	plugins.map(plugin =>
		plugin && typeof plugin === "object" && "transformIndexHtml" in plugin
			? { ...plugin, transformIndexHtml: undefined }
			: plugin
	)

export default defineConfig({
	// the landing page's 3D scene pulls in three.js, which is inherently larger than the default 500 kB warning limit
	build: { chunkSizeWarningLimit: 1000 },
	plugins: [
		paraglideVitePlugin({
			project: "./project.inlang",
			outdir: "./src/lib/paraglide",
			emitTsDeclarations: true,
			// No URL prefixes yet, so Roblox client and API routes stay untouched. A saved cookie wins over Accept-Language, which wins over English.
			strategy: ["cookie", "preferredLanguage", "baseLocale"],
		}),
		{
			name: "surql",
			transform(src: string, id: string) {
				// empty mappings: the wrapper adds no useful mapping into the query, and without a map vite warns that the sourcemap is broken
				if (id.endsWith(".surql"))
					return {
						code: `export default \`${src}\``,
						map: { mappings: "" },
					}
			},
		},
		...withoutIndexHtml(UnoCSS({ extractors: [extractorSvelte] })),
		sveltekit({
			// precompress writes .br and .gz variants of client and prerendered assets, which are negotiated per request
			adapter: adapter({ precompress: true }),

			// shorter hashes (normal hashes are svelte-{hash}). This doesn't work in development so expect a warning from vite-plugin-svelte, though works fine in production builds.
			compilerOptions: {
				cssHash: ({ hash, filename }) => `s${hash(filename)}`,

				experimental: {
					async: true,
				},
				modernAst: true,
				// These become defaults in Svelte 6
				runes: true,
			},

			experimental: {
				remoteFunctions: true,
			},

			// Consult https://github.com/sveltejs/svelte-preprocess for more information about preprocessors
			preprocess: vitePreprocess(),
		}),
		devtoolsJson(),
	],
	ssr: { noExternal: ["d3-interpolate"] },
})
