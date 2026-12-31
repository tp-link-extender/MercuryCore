import type { NoteSong } from "#lib/server/appleMusic.ts"

const previewSeconds = 30

// Plays one song preview at a time.
export class NotePlayer {
	#audio: HTMLAudioElement | undefined
	#playing = $state<number>()
	#paused = $state(false)
	#failed = $state(false)
	#duration = $state(previewSeconds)
	#elapsed = $state(0)
	#allowed: () => boolean

	/** allowed is checked on every toggle, which does nothing if it returns false. */
	constructor(allowed: () => boolean) {
		this.#allowed = allowed
	}

	get failed(): boolean {
		return this.#failed
	}

	get progress(): number {
		return this.#elapsed / this.#duration
	}

	/** Whether this song is loaded, even if paused. */
	isCurrent(song: NoteSong): boolean {
		return this.#playing === song.id
	}

	isRunning(song: NoteSong): boolean {
		return this.isCurrent(song) && !this.#paused
	}

	stop(): void {
		const audio = this.#audio
		this.#audio = undefined
		if (audio) {
			audio.pause()
			audio.removeAttribute("src")
			audio.load()
		}
		this.#playing = undefined
		this.#paused = false
		this.#elapsed = 0
		this.#duration = previewSeconds
		this.#failed = false
	}

	toggle(song: NoteSong): void {
		if (!this.#allowed()) return
		if (!this.#audio || !this.isCurrent(song)) {
			this.#start(song)
			return
		}
		if (this.#paused) {
			this.#play(this.#audio)
			return
		}
		this.#paused = true
		this.#audio.pause()
	}

	#unavailable(audio: HTMLAudioElement): void {
		if (this.#audio !== audio) return
		this.stop()
		this.#failed = true
	}

	#play(audio: HTMLAudioElement): void {
		this.#paused = false
		audio.play().catch(error => {
			if (error?.name !== "AbortError") this.#unavailable(audio)
		})
	}

	#start(song: NoteSong): void {
		this.stop()
		const audio = new Audio(song.preview)
		audio.volume = 0.25
		this.#audio = audio
		this.#playing = song.id
		const syncPaused = (): void => {
			if (this.#audio === audio) this.#paused = audio.paused
		}
		audio.addEventListener("play", syncPaused)
		audio.addEventListener("pause", syncPaused)
		audio.addEventListener("durationchange", () => {
			if (this.#audio === audio && audio.duration > 0)
				this.#duration = Math.min(audio.duration, previewSeconds)
		})
		audio.addEventListener("timeupdate", () => {
			if (this.#audio !== audio) return
			if (audio.currentTime >= this.#duration) this.stop()
			else this.#elapsed = audio.currentTime
		})
		audio.addEventListener("ended", () => {
			if (this.#audio === audio) this.stop()
		})
		audio.addEventListener("error", () => this.#unavailable(audio))
		this.#play(audio)
	}
}
