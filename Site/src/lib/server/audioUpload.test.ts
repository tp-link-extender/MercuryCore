import { describe, expect, test } from "bun:test"
import { audioUploadMaxBytes, audioUploadMaxSeconds } from "#lib/audioUpload.ts"
import { audioTone, hasFfmpeg } from "./audioTestTone.ts"
import { validateAudioUpload } from "./audioUpload.ts"

const testWithFfmpeg = test.skipIf(!hasFfmpeg)
const tone = (): Promise<ArrayBuffer> => audioTone("vorbis")
const invalid = { ok: false, reason: "invalid" } as const

interface Page {
	body: number
	end: number
	start: number
}

function pages(buffer: ArrayBuffer): Page[] {
	const bytes = new Uint8Array(buffer)
	const result: Page[] = []
	let start = 0
	while (start < bytes.length) {
		const body = start + 27 + bytes[start + 26]
		const end =
			body +
			bytes
				.subarray(start + 27, body)
				.reduce((sum, size) => sum + size, 0)
		result.push({ body, end, start })
		start = end
	}
	return result
}

function updateChecksum(buffer: ArrayBuffer, { start, end }: Page): void {
	const bytes = new Uint8Array(buffer)
	const view = new DataView(buffer)
	view.setUint32(start + 22, 0, true)
	let crc = 0
	for (let i = start; i < end; i++) {
		crc ^= bytes[i] << 24
		for (let bit = 0; bit < 8; bit++)
			crc = (crc << 1) ^ (crc & 0x80000000 ? 0x04c11db7 : 0)
	}
	view.setUint32(start + 22, crc >>> 0, true)
}

describe("Vorbis audio upload validation", () => {
	testWithFfmpeg(
		"decodes an original 440 Hz, 2.1-second Vorbis tone",
		async () => {
			expect(await validateAudioUpload(await tone())).toEqual({
				durationSeconds: 2.1,
				ok: true,
			})
		}
	)

	test("rejects an Ogg magic string", async () => {
		expect(
			await validateAudioUpload(new TextEncoder().encode("OggS").buffer)
		).toEqual(invalid)
	})

	testWithFfmpeg("rejects a real Opus stream", async () => {
		expect(await validateAudioUpload(await audioTone("opus"))).toEqual(
			invalid
		)
	})

	test("rejects oversized data before decoding", async () => {
		expect(
			await validateAudioUpload(new ArrayBuffer(audioUploadMaxBytes + 1))
		).toEqual({
			ok: false,
			reason: "tooLarge",
		})
	})

	testWithFfmpeg(
		"rejects missing EOS, corrupt checksums, and trailing data",
		async () => {
			const buffer = await tone()
			expect(await validateAudioUpload(buffer.slice(0, -1))).toEqual(
				invalid
			)
			expect(
				await validateAudioUpload(
					buffer.slice(0, pages(buffer).at(-1)?.start)
				)
			).toEqual(invalid)
			const bytes = new Uint8Array(buffer)
			bytes[bytes.length - 1] ^= 1
			expect(await validateAudioUpload(buffer)).toEqual(invalid)
			const trailing = new Uint8Array(bytes.length + 1)
			trailing.set(new Uint8Array(await tone()))
			expect(await validateAudioUpload(trailing.buffer)).toEqual(invalid)
		}
	)

	testWithFfmpeg(
		"rejects chained streams and discontinuous pages",
		async () => {
			const buffer = await tone()
			const chained = new Uint8Array(buffer.byteLength * 2)
			chained.set(new Uint8Array(buffer))
			chained.set(new Uint8Array(buffer), buffer.byteLength)
			expect(await validateAudioUpload(chained.buffer)).toEqual(invalid)
			const [, page] = pages(buffer)
			new DataView(buffer).setUint32(page.start + 18, 8, true)
			updateChecksum(buffer, page)
			expect(await validateAudioUpload(buffer)).toEqual(invalid)
		}
	)

	testWithFfmpeg(
		"rejects invalid Vorbis setup even when framing and checksum are valid",
		async () => {
			const buffer = await tone()
			const bytes = new Uint8Array(buffer)
			const [, page] = pages(buffer)
			let setup = page.body
			for (let i = page.start + 27; i < page.body; i++) {
				setup += bytes[i]
				if (bytes[i] < 255) break
			}
			// Preserve the Vorbis setup packet's signature, but destroy its codec tables.
			bytes.fill(0, setup + 7, page.end)
			updateChecksum(buffer, page)
			expect(await validateAudioUpload(buffer)).toEqual(invalid)
		}
	)

	testWithFfmpeg(
		"checks the declared duration before decoding and matches decoded samples",
		async () => {
			const buffer = await tone()
			const final = pages(buffer).at(-1)
			if (!final) throw new Error("Fixture has no pages")
			const view = new DataView(buffer)
			view.setBigInt64(
				final.start + 6,
				BigInt(22050 * audioUploadMaxSeconds + 1),
				true
			)
			updateChecksum(buffer, final)
			expect(await validateAudioUpload(buffer)).toEqual({
				ok: false,
				reason: "tooLong",
			})
			view.setBigInt64(final.start + 6, 100_000n, true)
			updateChecksum(buffer, final)
			expect(await validateAudioUpload(buffer)).toEqual(invalid)
		}
	)
})
