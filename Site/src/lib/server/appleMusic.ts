import { type } from "arktype"
import { applePreviewOrigin } from "./applePreviewOrigin.ts"
import { FixedWindow } from "./fixedWindow.ts"

export interface NoteSong {
	artist: string
	artwork?: string
	explicit?: boolean
	id: number
	preview: string
	title: string
	url: string
}

interface CataloguePage {
	artistIds: number[]
	songs: NoteSong[]
}

const artist = type({
	artistId: "number.integer > 0",
	wrapperType: "'artist'",
})

const track = type({
	"artistId?": "number.integer > 0",
	artistName: "1 <= string <= 512",
	"artworkUrl100?": "string | null",
	kind: "'song'",
	previewUrl: "string",
	"trackExplicitness?": "string",
	trackId: "number.integer > 0",
	trackName: "1 <= string <= 512",
	trackViewUrl: "string",
})

function appleUrl(
	value: string,
	kind: "preview" | "link" | "artwork"
): boolean {
	const url = URL.parse(value)
	if (url?.protocol !== "https:" || url.username || url.password || url.port)
		return false
	if (kind === "artwork") return url.hostname.endsWith(".mzstatic.com")
	if (kind === "preview") return url.origin === applePreviewOrigin
	return (
		url.hostname === "music.apple.com" ||
		url.hostname === "itunes.apple.com"
	)
}

function cataloguePage(data: unknown): CataloguePage {
	if (
		!data ||
		typeof data !== "object" ||
		!("results" in data) ||
		!Array.isArray(data.results)
	)
		throw new Error("Invalid Apple catalogue response")
	const songs = new Map<number, NoteSong>()
	const artistIds = new Set<number>()
	for (const item of data.results) {
		if (artist.allows(item)) {
			if (Number.isSafeInteger(item.artistId))
				artistIds.add(item.artistId)
			continue
		}
		const song = track(item)
		if (
			song instanceof type.errors ||
			!Number.isSafeInteger(song.trackId) ||
			!appleUrl(song.previewUrl, "preview") ||
			!appleUrl(song.trackViewUrl, "link")
		)
			continue
		if (song.artistId && Number.isSafeInteger(song.artistId))
			artistIds.add(song.artistId)
		const artwork = song.artworkUrl100
		songs.set(song.trackId, {
			artist: song.artistName,
			...(artwork && appleUrl(artwork, "artwork") ? { artwork } : {}),
			...(song.trackExplicitness === "explicit"
				? { explicit: true }
				: {}),
			id: song.trackId,
			preview: song.previewUrl,
			title: song.trackName,
			url: song.trackViewUrl,
		})
	}
	return { artistIds: [...artistIds], songs: [...songs.values()] }
}

const normalise = (text: string): string =>
	text
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim()

const songKey = (song: NoteSong): string =>
	`${normalise(song.artist)}:${normalise(song.title)}`

// Pair versions by artist and title, keeping distinct Apple IDs for playback and saving.
function includeExplicit(
	term: string,
	results: NoteSong[],
	tracks: NoteSong[]
): NoteSong[] {
	const words = normalise(term).split(" ").filter(Boolean)
	const existing = new Set(results.filter(song => song.explicit).map(songKey))
	const versions = new Map<string, NoteSong>()
	for (const track of tracks) {
		if (!track.explicit) continue
		const key = songKey(track)
		if (!existing.has(key) && !versions.has(key)) versions.set(key, track)
	}

	const merged = new Map<number, NoteSong>()
	for (const song of results) {
		merged.set(song.id, song)
		const key = songKey(song)
		const alternate = versions.get(key)
		if (!alternate) continue
		merged.set(alternate.id, alternate)
		versions.delete(key)
	}
	if (!words.length) return [...merged.values()]

	// Artist searches can also find titles with no clean release.
	const extra = [...versions].filter(([key]) =>
		words.every(word => key.includes(word))
	)
	const songs = [...merged.values()]
	for (const [, track] of extra) {
		if (songs.length >= 24) break
		if (!merged.has(track.id)) songs.push(track)
	}
	return songs
}

const perUserLimits = Object.freeze({ artist: 4, save: 2, search: 10 })

// Cache only catalogue metadata. A selection can normally be validated without another Apple request.
export class AppleCatalogue {
	private readonly requests = new FixedWindow()
	private readonly pending = new Map<string, Promise<CataloguePage>>()
	private readonly cache = new Map<
		string,
		{ until: number; page: CataloguePage }
	>()

	constructor(
		private readonly request: (
			url: URL,
			init: RequestInit
		) => Promise<Response> = fetch
	) {}

	private async load(
		url: URL,
		userId: string,
		kind: keyof typeof perUserLimits
	): Promise<CataloguePage> {
		const now = Date.now()
		for (const [key, item] of this.cache)
			if (item.until <= now) this.cache.delete(key)
		const cached = this.cache.get(url.href)
		if (cached) return cached.page
		const pending = this.pending.get(url.href)
		if (pending) return pending

		// Limit optional artist lookups separately and reserve 2 requests for uncached saves.
		if (
			!this.requests.hit(
				`${kind}:${userId}`,
				60_000,
				perUserLimits[kind]
			) ||
			(kind !== "save" && !this.requests.hit("search", 60_000, 18)) ||
			!this.requests.hit("apple", 60_000, 20)
		)
			throw new Error("Apple catalogue request limit reached")
		const loading = this.fetchPage(url)
		this.pending.set(url.href, loading)
		try {
			const page = await loading
			this.cache.set(url.href, { page, until: Date.now() + 300_000 })
			return page
		} finally {
			this.pending.delete(url.href)
		}
	}

	private async fetchPage(url: URL): Promise<CataloguePage> {
		const response = await this.request(url, {
			redirect: "error",
			signal: AbortSignal.timeout(5000),
		})
		if (!response.ok)
			throw new Error(`Apple catalogue returned ${response.status}`)
		return cataloguePage(await response.json())
	}

	async search(term: string, userId: string): Promise<NoteSong[]> {
		const url = new URL(
			"https://itunes.apple.com/search?media=music&entity=musicArtist,song&limit=12&country=GB&explicit=Yes"
		)
		url.searchParams.set("term", term.trim().toLowerCase())
		const { songs, artistIds } = await this.load(url, userId, "search")
		if (!artistIds.length) return songs

		// Search can omit explicit tracks even with explicit=Yes. Batch the top artists in one lookup.
		const lookup = new URL(
			"https://itunes.apple.com/lookup?country=GB&entity=song&limit=50&explicit=Yes"
		)
		lookup.searchParams.set("id", artistIds.slice(0, 3).join(","))
		const related = await this.load(lookup, userId, "artist").catch(
			() => null
		)
		return related ? includeExplicit(term, songs, related.songs) : songs
	}

	async find(id: number, userId: string): Promise<NoteSong | undefined> {
		if (!Number.isSafeInteger(id) || id <= 0) return
		for (const item of this.cache.values()) {
			if (item.until <= Date.now()) continue
			const song = item.page.songs.find(song => song.id === id)
			if (song) return song
		}
		const url = new URL("https://itunes.apple.com/lookup?country=GB")
		url.searchParams.set("id", String(id))
		const page = await this.load(url, userId, "save")
		return page.songs.find(song => song.id === id)
	}
}

export const appleCatalogue = new AppleCatalogue()
