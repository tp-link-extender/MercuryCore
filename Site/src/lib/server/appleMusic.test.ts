import { expect, test } from "bun:test"
import { AppleCatalogue } from "./appleMusic.ts"

const track = {
	artistName: "Artist",
	artworkUrl100: "https://is1-ssl.mzstatic.com/example.jpg",
	kind: "song",
	previewUrl: "https://audio-ssl.itunes.apple.com/example.m4a",
	trackId: 42,
	trackName: "Song",
	trackViewUrl: "https://music.apple.com/gb/album/example/40?i=42",
}

test("search validates and deduplicates Apple songs and reuses metadata for saving", async () => {
	const calls: URL[] = []
	const catalogue = new AppleCatalogue(async url => {
		calls.push(url)
		return Response.json({
			results: [
				track,
				track,
				{ ...track, previewUrl: null, trackId: 43 },
				{
					...track,
					previewUrl: "https://itunes.apple.com.example.com/audio",
					trackId: 44,
				},
				{ ...track, trackId: 45, trackViewUrl: "javascript:alert(1)" },
				{ ...track, kind: "podcast", trackId: 46 },
				{
					...track,
					previewUrl: "https://other.itunes.apple.com/example.m4a",
					trackId: 47,
				},
			],
		})
	})
	const songs = await catalogue.search(" R&B ", "user")
	expect(songs).toEqual([
		{
			artist: "Artist",
			artwork: track.artworkUrl100,
			id: 42,
			preview: track.previewUrl,
			title: "Song",
			url: track.trackViewUrl,
		},
	])
	expect(await catalogue.search("r&b", "user")).toEqual(songs)
	expect(await catalogue.find(42, "user")).toEqual(songs[0])
	expect(calls).toHaveLength(1)
	expect(calls[0].searchParams.get("term")).toBe("r&b")
	expect(calls[0].searchParams.get("entity")).toBe("musicArtist,song")
	expect(calls[0].searchParams.get("explicit")).toBe("Yes")
})

test("artist lookup adds explicit versions next to clean songs and caches the exact selection", async () => {
	const calls: URL[] = []
	const clean = {
		...track,
		artistId: 10,
		collectionExplicitness: "explicit",
		trackExplicitness: "cleaned",
	}
	const explicit = { ...clean, trackExplicitness: "explicit", trackId: 43 }
	const catalogue = new AppleCatalogue(async url => {
		calls.push(url)
		if (url.pathname === "/search")
			return Response.json({
				results: [
					clean,
					{
						...clean,
						artistId: 20,
						artistName: "Second",
						trackId: 44,
					},
				],
			})
		return Response.json({
			results: [
				explicit,
				explicit,
				{ ...explicit, trackId: 45 },
				{ ...explicit, trackId: 46, trackName: "Unrelated" },
				{
					...explicit,
					previewUrl: "https://example.org/song",
					trackId: 47,
				},
			],
		})
	})
	const songs = await catalogue.search("Artist Song", "user")
	expect(songs.map(song => song.id)).toEqual([42, 43, 44])
	expect(songs[0].explicit).toBeUndefined()
	expect(songs[1].explicit).toBe(true)
	expect(await catalogue.find(43, "user")).toEqual(songs[1])
	expect(await catalogue.search("artist song", "user")).toEqual(songs)
	expect(calls).toHaveLength(2)
	expect(calls[1].searchParams.get("id")).toBe("10,20")
	expect(calls[1].searchParams.get("entity")).toBe("song")
})

test("an artist match can surface explicit-only songs without unrelated lookup results", async () => {
	const catalogue = new AppleCatalogue(async url =>
		Response.json({
			results:
				url.pathname === "/search"
					? [{ artistId: 10, wrapperType: "artist" }]
					: [
							{ ...track, trackExplicitness: "explicit" },
							{
								...track,
								artistName: "Other",
								trackExplicitness: "explicit",
								trackId: 43,
							},
						],
		})
	)
	expect(await catalogue.search("Artist", "user")).toMatchObject([
		{ explicit: true, id: 42 },
	])
})

test("failed artist lookups preserve the original results and can be retried", async () => {
	let lookups = 0
	const catalogue = new AppleCatalogue(async url => {
		if (url.pathname === "/search")
			return Response.json({ results: [{ ...track, artistId: 10 }] })
		if (++lookups === 1) return new Response(null, { status: 503 })
		return Response.json({
			results: [{ ...track, trackExplicitness: "explicit", trackId: 43 }],
		})
	})
	expect(
		(await catalogue.search("Artist", "user")).map(song => song.id)
	).toEqual([42])
	expect(
		(await catalogue.search("Artist", "user")).map(song => song.id)
	).toEqual([42, 43])
})

test("songs remain selectable without artwork and discard untrusted image URLs", async () => {
	const catalogue = new AppleCatalogue(async () =>
		Response.json({
			results: [
				{ ...track, artworkUrl100: undefined },
				{
					...track,
					artworkUrl100: "https://mzstatic.com.example.com/cover.jpg",
					trackId: 43,
				},
				{
					...track,
					artworkUrl100: "http://is1-ssl.mzstatic.com/cover.jpg",
					trackId: 44,
				},
			],
		})
	)
	const songs = await catalogue.search("test", "user")
	expect(songs).toHaveLength(3)
	for (const song of songs) expect(song.artwork).toBeUndefined()
})

test("uncached selections must match Apple's lookup by ID", async () => {
	const catalogue = new AppleCatalogue(async url => {
		expect(url.pathname).toBe("/lookup")
		return Response.json({
			results: [{ ...track, trackExplicitness: "explicit" }],
		})
	})
	expect(await catalogue.find(0, "user")).toBeUndefined()
	expect(await catalogue.find(41, "user")).toBeUndefined()
	expect(await catalogue.find(42, "user")).toMatchObject({
		explicit: true,
		id: 42,
	})
})

test("temporary failures are not cached", async () => {
	let calls = 0
	const catalogue = new AppleCatalogue(async () =>
		++calls === 1
			? new Response(null, { status: 503 })
			: Response.json({ results: [] })
	)
	await expect(catalogue.search("test", "user")).rejects.toThrow()
	expect(await catalogue.search("test", "user")).toEqual([])
})

test("simultaneous searches share both catalogue requests", async () => {
	let calls = 0
	const catalogue = new AppleCatalogue(async () => {
		calls++
		return Response.json({ results: [{ ...track, artistId: 10 }] })
	})
	const results = await Promise.all([
		catalogue.search("Artist", "one"),
		catalogue.search(" artist ", "two"),
	])
	expect(calls).toBe(2)
	expect(results[0]).toEqual(results[1])
})

test("one user cannot exhaust searches and searches leave room for saves", async () => {
	let calls = 0
	const catalogue = new AppleCatalogue(async url => {
		calls++
		const id = Number(url.searchParams.get("id")) || calls
		return Response.json({
			results: [{ ...track, artistId: id, trackId: id }],
		})
	})
	for (let i = 0; i < 10; i++)
		expect(await catalogue.search(`term${i}`, "one")).toHaveLength(1)
	expect(calls).toBe(14)
	await expect(catalogue.search("extra", "one")).rejects.toThrow()
	expect(await catalogue.search("other", "two")).toHaveLength(1)
	expect(await catalogue.search("another", "two")).toHaveLength(1)
	await expect(catalogue.search("over", "two")).rejects.toThrow()
	expect(calls).toBe(18)
	expect(await catalogue.find(101, "one")).toMatchObject({ id: 101 })
	expect(await catalogue.find(102, "two")).toMatchObject({ id: 102 })
	await expect(catalogue.find(103, "three")).rejects.toThrow()
	expect(await catalogue.find(101, "three")).toMatchObject({ id: 101 })
	expect(calls).toBe(20)
})
