import { audioUploadMaxSeconds } from "#lib/audioUpload.ts"
import { matchesAscii } from "./audioUpload.ts"

type MidiUpload =
	| { ok: true; bytes: Uint8Array<ArrayBuffer>; durationSeconds: number }
	| { ok: false; reason: "invalid" | "tooLong" }

const invalid = Object.freeze({ ok: false, reason: "invalid" } as const)
const metaLengths = new Map([
	[0x00, 2], // Sequence number
	[0x20, 1], // Channel prefix
	[0x21, 1], // MIDI port
	[0x2f, 0], // End of track
	[0x51, 3], // Tempo
	[0x54, 5], // SMPTE offset
	[0x58, 4], // Time signature
	[0x59, 2], // Key signature
])

// FluidSynth cannot read F7 escapes or split SysEx packets. Mark these as sequencer-specific metadata so the delta times are retained.
function skipDevicePackets(
	bytes: Uint8Array<ArrayBuffer>,
	packets: Map<number, number[]>
): Uint8Array<ArrayBuffer> {
	if (packets.size === 0) return bytes
	let extra = 0
	for (const offsets of packets.values()) extra += offsets.length
	const output = new Uint8Array(bytes.length + extra)
	const view = new DataView(output.buffer)
	let start = 0
	let added = 0
	for (const [lengthOffset, offsets] of packets) {
		const lengthPosition = lengthOffset + added
		for (const offset of offsets) {
			output.set(bytes.subarray(start, offset), start + added)
			output.set([0xff, 0x7f], offset + added)
			start = offset + 1
			added++
		}
		view.setUint32(
			lengthPosition,
			view.getUint32(lengthPosition) + offsets.length
		)
	}
	output.set(bytes.subarray(start), start + added)
	return output
}

/** Standard MIDI files with a shared tick clock and a conductor track for tempo changes. */
export function inspectMidiUpload(buffer: ArrayBuffer): MidiUpload {
	const bytes = new Uint8Array(buffer)
	const view = new DataView(buffer)
	if (
		bytes.length < 14 ||
		!matchesAscii(bytes, 0, "MThd") ||
		view.getUint32(4) !== 6
	)
		return invalid
	const format = view.getUint16(8)
	const tracks = view.getUint16(10)
	const division = view.getUint16(12)
	// The bundled FluidSynth player can silently drop tracks above 127.
	if (format > 1 || !tracks || tracks > 127 || (!format && tracks !== 1))
		return invalid
	if (!division || division >= 0x8000) return invalid

	let offset = 14
	let end = offset
	function readVariableLength(): number {
		let value = 0
		for (let i = 0; i < 4 && offset < end; i++) {
			const byte = bytes[offset++]
			value = value * 128 + (byte & 127)
			if (byte < 128) return value
		}
		return -1
	}

	let tempo = 500_000
	let elapsed = 0
	let conductorTicks = 0
	let longest = 0
	let events = 0
	const packets = new Map<number, number[]>()
	const limit = audioUploadMaxSeconds * 1_000_000 * division
	for (let track = 0; track < tracks; track++) {
		if (offset + 8 > bytes.length || !matchesAscii(bytes, offset, "MTrk"))
			return invalid
		const lengthOffset = offset + 4
		end = offset + 8 + view.getUint32(lengthOffset)
		offset += 8
		if (end > bytes.length) return invalid
		let ticks = 0
		let runningStatus = 0
		let ended = false
		let inSysEx = false
		while (offset < end) {
			// Bound the number of events that the synthesiser has to allocate, even for zero-length deltas.
			if (++events > 250_000) return invalid
			const delta = readVariableLength()
			if (delta < 0 || offset >= end) return invalid
			ticks += delta
			if (!track) elapsed += delta * tempo
			if (bytes[offset] >= 128) runningStatus = bytes[offset++]
			if (runningStatus < 128) return invalid
			if (runningStatus < 240) {
				if (inSysEx) return invalid
				const kind = runningStatus >> 4
				const count = kind === 12 || kind === 13 ? 1 : 2
				if (offset + count > end) return invalid
				for (let i = 0; i < count; i++)
					if (bytes[offset++] >= 128) return invalid
				continue
			}

			const status = runningStatus
			runningStatus = 0
			if (status !== 0xff && status !== 0xf0 && status !== 0xf7)
				return invalid
			if (offset >= end) return invalid
			const statusOffset = offset - 1
			const meta = status === 0xff ? bytes[offset++] : undefined
			const size = readVariableLength()
			if (size < 0 || offset + size > end) return invalid
			if (meta === undefined) {
				// F7 can also be a standalone escape, which has no required terminator.
				if (status === 0xf0 && inSysEx) return invalid
				if (status === 0xf0 || inSysEx) {
					inSysEx = !size || bytes[offset + size - 1] !== 0xf7
					const dataEnd = offset + size - (inSysEx ? 0 : 1)
					for (let i = offset; i < dataEnd; i++)
						if (bytes[i] >= 128) return invalid
				}
				if (status === 0xf7 || inSysEx) {
					const offsets = packets.get(lengthOffset)
					if (offsets) offsets.push(statusOffset)
					else packets.set(lengthOffset, [statusOffset])
				}
				offset += size
				continue
			}
			const required = metaLengths.get(meta)
			if (meta >= 128 || (required !== undefined && size !== required))
				return invalid
			if (meta === 0x51) {
				if (track) return invalid
				tempo = bytes[offset] * 65536 + view.getUint16(offset + 1)
				if (!tempo) return invalid
			}
			if (meta === 0x2f) {
				if (inSysEx || offset !== end) return invalid
				ended = true
			}
			offset += size
		}
		if (!ended) return invalid
		longest = Math.max(longest, ticks)
		// The final conductor tempo applies to all tracks beyond its end.
		if (track === 0) conductorTicks = ticks
	}
	if (offset !== bytes.length || !longest) return invalid
	const duration = elapsed + (longest - conductorTicks) * tempo
	if (duration > limit) return { ok: false, reason: "tooLong" }
	return {
		bytes: skipDevicePackets(bytes, packets),
		durationSeconds: duration / (1_000_000 * division),
		ok: true,
	}
}
