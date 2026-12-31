import { expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { assetResponse } from "./assetResponse.ts"
import { audioTone, hasFfmpeg } from "./audioTestTone.ts"
import { audioTool } from "./audioTool.ts"
import { validateAudioUpload } from "./audioUpload.ts"

test.skipIf(!hasFfmpeg || !audioTool("ffprobe"))(
	"converts raw FLAC for the 2013 client and names the download after the converted bytes",
	async () => {
		const tone = await audioTone("flac")
		const storage = new Uint8Array(tone.byteLength + 2)
		storage.set(new Uint8Array(tone), 1)
		const response = await assetResponse(storage.subarray(1, -1))
		expect(response.status).toBe(200)
		const output = await response.arrayBuffer()
		expect((await validateAudioUpload(output)).ok).toBe(true)
		const hash = createHash("md5")
			.update(new Uint8Array(output))
			.digest("hex")
		expect(response.headers.get("Content-Disposition")).toBe(
			`attachment; filename="${hash}"`
		)
	}
)

test("never sends invalid FLAC to the client", async () => {
	const response = await assetResponse(new TextEncoder().encode("fLaC"))
	expect(response.status).toBe(415)
	expect(response.body).toBeNull()
})

test("leaves other binary assets untouched", async () => {
	const bytes = new Uint8Array([0, 255, 1, 2])
	const response = await assetResponse(bytes)
	expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes)
})
