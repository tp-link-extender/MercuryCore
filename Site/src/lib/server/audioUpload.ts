import { setImmediate } from "node:timers/promises"
import { OggVorbisDecoder } from "@wasm-audio-decoders/ogg-vorbis"
import CodecParser, { type OggPage } from "codec-parser"
import { audioUploadMaxBytes, audioUploadMaxSeconds } from "#lib/audioUpload.ts"

export type AudioUploadValidation =
	| { ok: true; durationSeconds: number }
	| { ok: false; reason: "invalid" | "tooLarge" | "tooLong" }

interface VorbisStream {
	audioPackets: number
	channels: number
	pages: number
	sampleRate: number
	samples: number
}

interface OggPageInfo {
	body: number
	granule: bigint
	segments: Uint8Array
}

const maxChannels = 2
const maxSampleRate = 96_000
const maxPages = 50_000
const maxAudioPackets = 250_000
// The WASM decoder accepts at most 128 KiB of compressed data per packet.
const maxPacketBytes = 128 * 1024

// Ogg uses a non-reflected CRC-32 with the checksum bytes themselves set to zero.
const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
	let crc = index << 24
	for (let bit = 0; bit < 8; bit++)
		crc = (crc << 1) ^ (crc & 0x80000000 ? 0x04c11db7 : 0)
	return crc >>> 0
})

function validChecksum(
	bytes: Uint8Array,
	start: number,
	end: number,
	expected: number
): boolean {
	let crc = 0
	for (let i = start; i < end; i++) {
		const value = i >= start + 22 && i < start + 26 ? 0 : bytes[i]
		crc = (crc << 8) ^ crcTable[(crc >>> 24) ^ value]
	}
	return crc >>> 0 === expected
}

/** Inspect complete pages in one logical Ogg stream, with no missing bytes, multiplexing or chaining. */
function* inspectOggPages(buffer: ArrayBuffer): Generator<OggPageInfo> {
	const bytes = new Uint8Array(buffer)
	const view = new DataView(buffer)
	if (bytes.length < 28) throw new Error("Invalid Ogg stream")
	const serial = view.getUint32(14, true)
	let offset = 0
	let pages = 0
	let packetBytes = 0
	let ended = false
	while (offset < bytes.length) {
		if (
			pages >= maxPages ||
			ended ||
			offset + 27 > bytes.length ||
			view.getUint32(offset) !== 0x4f676753 ||
			bytes[offset + 4] !== 0
		)
			throw new Error("Invalid Ogg page")
		const flags = bytes[offset + 5]
		if (
			flags > 7 ||
			Boolean(flags & 2) !== (pages === 0) ||
			Boolean(flags & 1) !== packetBytes > 0 ||
			view.getUint32(offset + 14, true) !== serial ||
			view.getUint32(offset + 18, true) !== pages
		)
			throw new Error("Invalid Ogg page sequence")

		const segmentCount = bytes[offset + 26]
		const body = offset + 27 + segmentCount
		if (!segmentCount || body > bytes.length)
			throw new Error("Invalid Ogg lacing table")
		const segments = bytes.subarray(offset + 27, body)
		let end = body
		let completed = false
		for (const size of segments) {
			end += size
			packetBytes += size
			if (end > bytes.length || packetBytes > maxPacketBytes)
				throw new Error("Invalid Ogg packet")
			if (size === 255) continue
			packetBytes = 0
			completed = true
		}
		if (
			!validChecksum(
				bytes,
				offset,
				end,
				view.getUint32(offset + 22, true)
			)
		)
			throw new Error("Invalid Ogg checksum")
		ended = Boolean(flags & 4)
		if (ended && (packetBytes !== 0 || !completed || end !== bytes.length))
			throw new Error("Invalid Ogg stream end")
		yield { body, granule: view.getBigInt64(offset + 6, true), segments }
		offset = end
		pages++
	}
	if (!ended) throw new Error("Incomplete Ogg stream")
}

const vorbisHeader = (
	bytes: Uint8Array,
	start: number,
	type: number
): boolean =>
	bytes[start] === type &&
	bytes[start + 1] === 0x76 &&
	bytes[start + 2] === 0x6f &&
	bytes[start + 3] === 0x72 &&
	bytes[start + 4] === 0x62 &&
	bytes[start + 5] === 0x69 &&
	bytes[start + 6] === 0x73

function validComments(
	bytes: Uint8Array,
	headerSize = 7,
	framing = true
): boolean {
	const limit = bytes.length - (framing ? 1 : 0)
	if (limit < headerSize + 8) return false
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
	const vendorBytes = view.getUint32(headerSize, true)
	let offset = headerSize + 4 + vendorBytes
	if (offset + 4 > limit) return false
	const count = view.getUint32(offset, true)
	offset += 4
	if (count > (limit - offset) / 4) return false
	for (let i = 0; i < count; i++) {
		if (offset + 4 > limit) return false
		offset += 4 + view.getUint32(offset, true)
	}
	return framing
		? offset === limit && (bytes[offset] & 1) === 1
		: offset <= limit
}

export const matchesAscii = (
	bytes: Uint8Array,
	offset: number,
	text: string
): boolean =>
	Array.from(text).every(
		(char, i) => bytes[offset + i] === char.codePointAt(0)
	)

/** Check the Ogg container and Opus stream headers before handing the audio packets to FFmpeg. */
export function inspectOpusUpload(buffer: ArrayBuffer): AudioUploadValidation {
	const bytes = new Uint8Array(buffer)
	try {
		// A mono/stereo stream using mapping family zero has a 19-byte identification header.
		if (
			bytes.length < 47 ||
			bytes[26] !== 1 ||
			bytes[27] !== 19 ||
			!matchesAscii(bytes, 28, "OpusHead") ||
			bytes[36] !== 1 ||
			bytes[37] < 1 ||
			bytes[37] > 2 ||
			bytes[46] !== 0
		)
			return { ok: false, reason: "invalid" }
		const preSkip = new DataView(buffer).getUint16(38, true)
		const maxGranule = BigInt(audioUploadMaxSeconds * 48_000 + preSkip)
		const comments = new Uint8Array(maxPacketBytes)
		let packets = 0
		let packetBytes = 0
		let lastGranule = 0n
		for (const page of inspectOggPages(buffer)) {
			let bodyOffset = page.body
			const packetsBeforePage = packets
			for (const size of page.segments) {
				if (packetBytes === 0 && size === 0)
					return { ok: false, reason: "invalid" }
				if (packets === 1) {
					if (
						packetBytes === 0 &&
						(size < 8 ||
							!matchesAscii(bytes, bodyOffset, "OpusTags"))
					)
						return { ok: false, reason: "invalid" }
					comments.set(
						bytes.subarray(bodyOffset, bodyOffset + size),
						packetBytes
					)
				}
				bodyOffset += size
				packetBytes += size
				if (size === 255) continue
				if (
					packets === 1 &&
					!validComments(comments.subarray(0, packetBytes), 8, false)
				)
					return { ok: false, reason: "invalid" }
				packets++
				packetBytes = 0
			}
			const { granule } = page
			if (granule > maxGranule) return { ok: false, reason: "tooLong" }
			if (
				packets > maxAudioPackets + 2 ||
				(granule === -1n && packets !== packetsBeforePage)
			)
				return { ok: false, reason: "invalid" }
			if (granule === -1n) continue
			if (
				granule < lastGranule ||
				(packets <= 2 && granule !== 0n) ||
				(packets > 2 && packets === packetsBeforePage)
			)
				return { ok: false, reason: "invalid" }
			lastGranule = granule
		}
		if (packets <= 2 || lastGranule <= BigInt(preSkip))
			return { ok: false, reason: "invalid" }
		return {
			durationSeconds: (Number(lastGranule) - preSkip) / 48_000,
			ok: true,
		}
	} catch {
		return { ok: false, reason: "invalid" }
	}
}

/**
 * Validate exactly one complete Ogg Vorbis stream before giving any data to the decoder.
 * Checks framing, checksums, packet order and size, and the declared duration.
 */
function inspectVorbis(
	buffer: ArrayBuffer
): VorbisStream | "invalid" | "tooLong" {
	const bytes = new Uint8Array(buffer)
	const view = new DataView(buffer)
	// The identification header occupies all of the first page: one 30-byte packet.
	if (
		bytes.length < 58 ||
		bytes[26] !== 1 ||
		bytes[27] !== 30 ||
		!vorbisHeader(bytes, 28, 1) ||
		view.getUint32(35, true) !== 0
	)
		return "invalid"

	const channels = view.getUint8(39)
	const sampleRate = view.getUint32(40, true)
	const shortBlock = bytes[56] & 15
	const longBlock = bytes[56] >> 4
	if (
		channels < 1 ||
		channels > maxChannels ||
		sampleRate < 1 ||
		sampleRate > maxSampleRate ||
		shortBlock < 6 ||
		longBlock > 13 ||
		shortBlock > longBlock ||
		(bytes[57] & 1) !== 1
	)
		return "invalid"

	const maxSamples = BigInt(sampleRate * audioUploadMaxSeconds)
	const packetLimit = Math.min(
		maxAudioPackets,
		Math.ceil(
			(Number(maxSamples) + 2 ** longBlock) / 2 ** (shortBlock - 1)
		) + 1
	)
	const comments = new Uint8Array(maxPacketBytes)
	let pages = 0
	let packets = 0
	let packetBytes = 0
	let lastGranule = 0n
	for (const page of inspectOggPages(buffer)) {
		let bodyOffset = page.body
		const packetsBeforePage = packets
		for (const size of page.segments) {
			if (
				packetBytes === 0 &&
				packets < 3 &&
				(size < 7 || !vorbisHeader(bytes, bodyOffset, packets * 2 + 1))
			)
				return "invalid"
			if (
				packetBytes === 0 &&
				packets >= 3 &&
				(!size || bytes[bodyOffset] & 1)
			)
				return "invalid"
			if (packets === 1)
				comments.set(
					bytes.subarray(bodyOffset, bodyOffset + size),
					packetBytes
				)
			bodyOffset += size
			packetBytes += size
			if (size === 255) continue
			if (
				packets === 1 &&
				!validComments(comments.subarray(0, packetBytes))
			)
				return "invalid"
			packets++
			packetBytes = 0
		}
		if (packets > 3 + packetLimit) return "invalid"
		const { granule } = page
		if (granule > maxSamples) return "tooLong"
		if (granule === -1n) {
			if (packets !== packetsBeforePage) return "invalid"
		} else {
			if (
				granule < lastGranule ||
				(packets <= 3 && granule !== 0n) ||
				(packets > 3 && packets === packetsBeforePage)
			)
				return "invalid"
			lastGranule = granule
		}
		pages++
	}
	if (packets < 5 || lastGranule <= 0n) return "invalid"

	return {
		audioPackets: packets - 3,
		channels,
		pages,
		sampleRate,
		samples: Number(lastGranule),
	}
}

function* parsePages(bytes: Uint8Array): Generator<OggPage> {
	const parser = new CodecParser<OggPage>("audio/ogg", {
		enableFrameCRC32: false,
	})
	for (const iterator of [parser.parseChunk(bytes), parser.flush()])
		for (let next = iterator.next(); !next.done; next = iterator.next())
			yield next.value
}

/**
 * Decode page by page and discard the PCM immediately, bounding memory even for long audio.
 * The first audio page is sent with the headers so that the decoder is initialised before reading PCM.
 */
async function decodeVorbis(
	buffer: ArrayBuffer,
	stream: VorbisStream
): Promise<boolean> {
	const decoder = new OggVorbisDecoder()
	await decoder.ready
	try {
		let pending: OggPage[] = []
		let decodedPackets = 0
		let pages = 0
		let samples = 0
		for (const page of parsePages(new Uint8Array(buffer))) {
			pages++
			pending.push(page)
			if (page.codecFrames.length === 0) continue
			decodedPackets += page.codecFrames.length
			const decoded = await decoder.decodeOggPages(pending)
			pending = []
			if (
				decoded.errors.length > 0 ||
				!Number.isSafeInteger(decoded.samplesDecoded) ||
				decoded.samplesDecoded < 0 ||
				decoded.sampleRate !== stream.sampleRate ||
				decoded.channelData.length !== stream.channels ||
				decoded.channelData.some(
					channel => channel.length !== decoded.samplesDecoded
				)
			)
				return false
			samples += decoded.samplesDecoded
			// Encoders can round an intermediate granule by one sample; the final decoded count must still match exactly.
			// oxlint-disable-next-line typescript/no-unnecessary-type-conversion -- codec-parser exposes a bigint despite declaring this field as number.
			const granule = Number(page.absoluteGranulePosition)
			if (
				samples > stream.samples ||
				Math.abs(samples - granule) > (page.isLastPage ? 0 : 1)
			)
				return false
			await setImmediate()
		}
		return (
			pages === stream.pages &&
			decodedPackets === stream.audioPackets &&
			samples === stream.samples
		)
	} finally {
		decoder.free()
	}
}

/** Validate uploaded Ogg Vorbis audio without trusting the file name or MIME type. */
export async function validateAudioUpload(
	buffer: ArrayBuffer
): Promise<AudioUploadValidation> {
	if (buffer.byteLength > audioUploadMaxBytes)
		return { ok: false, reason: "tooLarge" }
	try {
		const stream = inspectVorbis(buffer)
		if (typeof stream === "string") return { ok: false, reason: stream }
		if (!(await decodeVorbis(buffer, stream)))
			return { ok: false, reason: "invalid" }
		return { durationSeconds: stream.samples / stream.sampleRate, ok: true }
	} catch {
		return { ok: false, reason: "invalid" }
	}
}
