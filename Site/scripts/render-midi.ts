import { Synthesizer, waitForReady } from "js-synthesizer"

// A separate Bun process keeps synthesis off the Site's event loop and lets the upload timeout stop it.
const sampleRate = Number(process.argv[2])
const frames = Number(process.argv[3])
const maxFrames = Number(process.argv[4])
const midi = await Bun.stdin.arrayBuffer()
const fluidSynth: unknown = import.meta.require("js-synthesizer/libfluidsynth")
Synthesizer.initializeWithFluidSynthModule(fluidSynth)
await waitForReady()

const synth = new Synthesizer()
synth.init(sampleRate, { polyphony: 128 })
try {
	const bank = Bun.file(Bun.resolveSync("generaluser", import.meta.dir))
	await synth.loadSFont(await bank.arrayBuffer())
	await synth.addSMFDataToPlayer(midi)
	await synth.playPlayer()

	// Stream the score in blocks. Only the final block needs room for the release.
	const block = 8192
	const capacity = block + maxFrames - frames
	const channels = [new Float32Array(capacity), new Float32Array(capacity)]
	const stereo = new Float32Array(capacity * 2)
	for (let start = 0; start < frames; start += block) {
		const final = start + block >= frames
		let count = final ? maxFrames - start : block
		const left = channels[0].subarray(0, count)
		const right = channels[1].subarray(0, count)
		synth.render([left, right])
		// FluidSynth loads the sequence lazily and can report a parse failure as an empty player.
		if (!start && !synth.getPlayerTotalTicks())
			throw new Error("FluidSynth could not load the MIDI tracks")
		if (final) {
			// Trim only the added silence. Keep rests in the score and fade any sustained sound at the cap.
			while (
				count > frames - start &&
				Math.abs(left[count - 1]) < 0.0001 &&
				Math.abs(right[count - 1]) < 0.0001
			)
				count--
			const fade = Math.min(count, Math.round(sampleRate * 0.01))
			for (let i = 0; i < fade; i++) {
				const index = count - i - 1
				left[index] *= i / fade
				right[index] *= i / fade
			}
		}
		for (let i = 0; i < count; i++) {
			stereo[2 * i] = left[i]
			stereo[2 * i + 1] = right[i]
		}
		await Bun.write(Bun.stdout, new Uint8Array(stereo.buffer, 0, count * 8))
	}
} finally {
	synth.close()
}
