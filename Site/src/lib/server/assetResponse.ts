import { createHash } from "node:crypto"
import { matchesAscii } from "#lib/server/audioUpload.ts"
import config from "#lib/server/config.ts"
import { prepareAudioUpload } from "#lib/server/prepareAudioUpload.ts"
import { isXML } from "#lib/server/xml.ts"
import { substituteRobloxAssetUrls } from "#lib/server/xmlTemplate.ts"

export const assetHeaders = (digest: string): { [_: string]: string } => ({
	"Content-Disposition": `attachment; filename="${digest}"`,
	"Content-Type": "binary/octet-stream",
})

const download = (file: string | Uint8Array<ArrayBuffer>): Response =>
	new Response(file, {
		headers: assetHeaders(createHash("md5").update(file).digest("hex")),
	})

/** Responds with an asset file, named after its contents. */
export async function assetResponse(
	file: string | Uint8Array<ArrayBuffer>
): Promise<Response> {
	// Legacy and external assets can bypass upload conversion. FMOD 4.32.5 crashes when opening native FLAC.
	if (typeof file !== "string" && matchesAscii(file, 0, "fLaC")) {
		const input =
			file.byteLength === file.buffer.byteLength
				? file.buffer
				: file.buffer.slice(
						file.byteOffset,
						file.byteOffset + file.byteLength
					)
		const result = await prepareAudioUpload(input)
		if (!result.ok) {
			const temporary =
				result.reason === "unavailable" ||
				result.reason === "conversionFailed"
			return new Response(null, { status: temporary ? 503 : 415 })
		}
		return download(new Uint8Array(result.bytes))
	}
	return download(file)
}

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
