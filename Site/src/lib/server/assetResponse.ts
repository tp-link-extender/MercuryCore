import { createHash } from "node:crypto"
import config from "#lib/server/config.ts"
import { isXML } from "#lib/server/xml.ts"
import { substituteRobloxAssetUrls } from "#lib/server/xmlTemplate.ts"

export const assetHeaders = (digest: string): { [_: string]: string } => ({
	"Content-Disposition": `attachment; filename="${digest}"`,
	"Content-Type": "binary/octet-stream",
})

/** Responds with an asset file, named after its contents. */
export const assetResponse = (
	file: string | Uint8Array<ArrayBuffer>
): Response =>
	new Response(file, {
		headers: assetHeaders(createHash("md5").update(file).digest("hex")),
	})

export const rewriteAssetUrls = (xml: string): string =>
	substituteRobloxAssetUrls(xml, `${config.Domain}/asset`)

// Only substitute if it's an XML file (re-encoding image files tends to corrupt them)
export async function substituteURLs(
	file: Bun.BunFile | Response
): Promise<string | Uint8Array<ArrayBuffer>> {
	const buf = await file.arrayBuffer()
	if (!isXML(buf)) return new Uint8Array(buf)

	return rewriteAssetUrls(new TextDecoder().decode(buf))
}
