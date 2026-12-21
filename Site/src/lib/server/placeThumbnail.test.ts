import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { runQueries, surreal } from "./db/testDatabase.ts"
import { placeIconPath, placeThumbnailPath } from "./images.ts"
import { buildLoadscript } from "./loadscript.ts"
import {
	InvalidThumbnailError,
	preparePlaceThumbnail,
	savePlaceImages,
	savePlaceThumbnail,
} from "./placeThumbnail.ts"
import { renderFileMatcher } from "./renderFileMatch.ts"

// Render scripts are compiled separately from the 2013 repository.
const template = Bun.file("../data/server/render/renderPlace.lua")
test.skipIf(!(await template.exists()))(
	"compiled place render uses the widescreen Orbiter callback with scripts disabled",
	async () => {
		const script = buildLoadscript(await template.text(), {
			ASSET_ID: 7,
			BASE_URL: "example.org",
			MAP_LOCATION:
				"https://example.org/asset/?id=7&render=test&downloadTicket=test",
			PING_URL: "http://127.0.0.1:64990/ping/test",
		})
		expect(script).toContain('"http://127.0.0.1:64990/ping/test"')
		expect(script).toContain(
			'game:Load("https://example.org/asset/?id=7&render=test&downloadTicket=test")'
		)
		expect(script).toMatch(/ScriptsDisabled\s*=\s*true[\s\S]*game:Load/)
		expect(script).toMatch(
			/:Click\(\s*["']PNG["']\s*,\s*1280\s*,\s*720\s*,\s*false\s*,\s*false\s*\)/
		)
		expect(script).toContain(String.raw`CompletedPlace\n`)
	}
)

test("place thumbnails are extensionless and late results leave the current frame intact", async () => {
	expect(placeThumbnailPath(7)).toBe("../data/thumbnails/place-7")
	const match = renderFileMatcher("Place", 7)
	expect(match("place-7")).toBe(true)
	expect(match("7")).toBe(false)
	expect(match("place-7.png")).toBe(false)
	const dir = await mkdtemp(join(tmpdir(), "place-thumbnail-"))
	try {
		const image = await sharp({
			create: {
				background: "red",
				channels: 3,
				height: 720,
				width: 1280,
			},
		})
			.png()
			.toBuffer()
		let current = ""
		const publish = (version: string) => {
			const previous = current
			current = version
			return Promise.resolve({ previous, published: true })
		}
		await savePlaceThumbnail(7, image, publish, dir)
		await savePlaceThumbnail(7, image, publish, dir)
		const latest = current
		await savePlaceThumbnail(
			7,
			image,
			() => Promise.resolve({ published: false }),
			dir
		)
		const jpeg = await sharp(image).jpeg().toBuffer()
		const square = await sharp(image).resize(420, 420).png().toBuffer()
		for (const invalid of [
			square,
			jpeg,
			Buffer.from("not PNG"),
			image.subarray(0, image.length / 2),
		]) {
			const failure = await savePlaceThumbnail(
				7,
				invalid,
				publish,
				dir
			).catch((err: unknown) => err)
			expect(failure).toBeInstanceOf(InvalidThumbnailError)
		}
		expect(current).toBe(latest)
		expect(match(`place-7-${latest}`)).toBe(true)
		expect(await readdir(dir)).toEqual([`place-7-${latest}`])
		expect(
			await Bun.file(placeThumbnailPath(7, latest, dir)).bytes()
		).toEqual(new Uint8Array(image))
	} finally {
		await rm(dir, { force: true, recursive: true })
	}
})

test("uploaded images are cropped around the centre without stretching", async () => {
	const input = await sharp({
		create: { background: "blue", channels: 3, height: 720, width: 1280 },
	})
		.extend({ background: "red", bottom: 400, top: 400 })
		.png()
		.toBuffer()
	const image = await preparePlaceThumbnail(
		new File([new Uint8Array(input)], "portrait.png")
	)
	const { data, info } = await sharp(image)
		.raw()
		.toBuffer({ resolveWithObject: true })
	expect(info).toMatchObject({ height: 720, width: 1280 })
	expect([...data.subarray(0, 3)]).toEqual([0, 0, 255])
	expect([...data.subarray(-3)]).toEqual([0, 0, 255])
	const failure = await preparePlaceThumbnail(
		new File(["bad"], "bad.png")
	).catch((err: unknown) => err)
	expect(failure).toBeInstanceOf(Error)
})

test("a rejected view save keeps both old images and removes both staged files", async () => {
	const dir = await mkdtemp(join(tmpdir(), "place-view-"))
	try {
		await Bun.write(placeIconPath(7, undefined, dir), "old icon")
		await Bun.write(placeThumbnailPath(7, "first", dir), "old thumbnail")
		const images = {
			icon: Buffer.from("icon"),
			thumbnail: Buffer.from("thumbnail"),
		}
		const rejected = await savePlaceImages(
			7,
			images,
			async version => {
				expect(
					await Bun.file(placeIconPath(7, version, dir)).text()
				).toBe("icon")
				expect(
					await Bun.file(placeThumbnailPath(7, version, dir)).text()
				).toBe("thumbnail")
				return { published: false }
			},
			dir
		)
		expect(rejected).toBe(false)
		expect((await readdir(dir)).toSorted()).toEqual([
			"7.avif",
			"place-7-first",
		])
		let current = ""
		const saved = await savePlaceImages(
			7,
			images,
			version => {
				current = version
				return Promise.resolve({ previous: "first", published: true })
			},
			dir
		)
		expect(saved).toBe(true)
		expect((await readdir(dir)).toSorted()).toEqual([
			`7-${current}.avif`,
			`place-7-${current}`,
		])
	} finally {
		await rm(dir, { force: true, recursive: true })
	}
})

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#.*$/gm,
		""
	)

function thumbnailSchema(): string {
	const init = sql("init")
	const placeSchema = init.slice(
		init.lastIndexOf(
			"BEGIN TRANSACTION;",
			init.indexOf("DEFINE TABLE OVERWRITE place ")
		),
		init.indexOf("DEFINE TABLE OVERWRITE playing ")
	)
	const renderSchema = init.slice(
		init.indexOf("DEFINE TABLE OVERWRITE render "),
		init.indexOf("DEFINE TABLE OVERWRITE thumbnailCache ")
	)
	return placeSchema + renderSchema
}

test.skipIf(!surreal)(
	"only the current place render can download and publish before expiry",
	() => {
		const results = runQueries(`
		${thumbnailSchema()}
		CREATE place:7 SET name = "Game";
		LET $place = place:7;
		LET $relativeId = 7;
		LET $renderType = "Place";
		LET $downloadHash = "old";
		${sql("db/renders/create")}
		LET $old = $place.thumbnailTask;
		LET $downloadHash = "current";
		${sql("db/renders/create")}
		LET $current = $place.thumbnailTask;
		LET $render = $old;
		LET $placeId = 7;
		${sql("db/renders/rendering")}
		${sql("db/renders/download")}
		LET $render = $current;
		${sql("db/renders/rendering")}
		${sql("db/renders/download")}
		LET $placeId = 8;
		${sql("db/renders/download")}
		LET $placeId = 7;
		LET $version = "accepted";
		${sql("db/renders/publish")}
		${sql("db/renders/download")}
		LET $render = $old;
		LET $version = "late";
		${sql("db/renders/publish")}
		${sql("db/renders/create")}
		LET $render = $place.thumbnailTask;
		UPDATE $render SET expires = time::now() - 1s;
		${sql("db/renders/download")}
		${sql("db/renders/expire")}
		${sql("db/renders/task")}
		RETURN { version: $place.thumbnailVersion, old: $old.status, current: $current.status };
	`)
		expect(
			results.filter(
				row => Array.isArray(row) && typeof row[0] === "string"
			)
		).toEqual([["current"]])
		expect(results.at(-2)).toEqual([
			{ relativeId: 7, status: "Error", type: "Place" },
		])
		expect(results.at(-1)).toEqual({
			current: "Completed",
			old: "Error",
			version: "accepted",
		})
	}
)

test.skipIf(!surreal)(
	"custom uploads block automatic jobs until a manual render succeeds",
	() => {
		const results = runQueries(`
		${thumbnailSchema()}
		DEFINE FUNCTION fn::currentContent($items: array) { RETURN ""; };
		CREATE place:7 SET name = "Game", thumbnailVersion = "first", iconVersion = "old";
		LET $place = place:7;
		LET $relativeId = 7;
		LET $renderType = "Place";
		LET $downloadHash = "hash";
		LET $automatic = true;
		${sql("db/renders/create")}
		LET $render = $place.thumbnailTask;
		LET $name = "Game";
		LET $description = "";
		LET $thumbnailVersion = "upload";
		LET $iconVersion = "icon";
		${sql("db/places/updateSettings")}
		LET $version = "late";
		${sql("db/renders/publish")}
		LET $thumbnailVersion = NONE;
		LET $iconVersion = NONE;
		${sql("db/places/updateSettings")}
		${sql("db/renders/create")}
		RETURN { stage: "upload", custom: $place.customThumbnail, version: $place.thumbnailVersion, jobs: array::len(SELECT id FROM render), old: $render.status };
		LET $automatic = false;
		${sql("db/renders/create")}
		LET $render = $place.thumbnailTask;
		${sql("db/renders/fail")}
		RETURN { stage: "failed", custom: $place.customThumbnail, version: $place.thumbnailVersion };
		${sql("db/renders/create")}
		LET $render = $place.thumbnailTask;
		${sql("db/renders/rendering")}
		LET $automatic = true;
		${sql("db/renders/create")}
		LET $version = "stale";
		${sql("db/renders/publish")}
		RETURN { stage: "republished", version: $place.thumbnailVersion, custom: $place.customThumbnail, cancelled: $render.status, cleared: $place.thumbnailTask IS NONE, icon: $place.iconVersion };
		LET $automatic = false;
		${sql("db/renders/create")}
		LET $render = $place.thumbnailTask;
		LET $version = "fresh";
		${sql("db/renders/publish")}
		LET $automatic = true;
		${sql("db/renders/create")}
		RETURN { stage: "restored", custom: $place.customThumbnail, version: $place.thumbnailVersion, next: $place.thumbnailTask.status };
	`)
		expect(results).toContainEqual({
			previous: "first",
			previousIcon: "old",
			published: true,
		})
		expect(results.filter(item => item === false)).toHaveLength(2)
		expect(results).toContainEqual({
			custom: true,
			jobs: 1,
			old: "Error",
			stage: "upload",
			version: "upload",
		})
		expect(results).toContainEqual({
			custom: true,
			stage: "failed",
			version: "upload",
		})
		expect(results).toContainEqual({
			cancelled: "Error",
			cleared: true,
			custom: true,
			icon: "icon",
			stage: "republished",
			version: "upload",
		})
		expect(results.at(-1)).toEqual({
			custom: false,
			next: "Pending",
			stage: "restored",
			version: "fresh",
		})
	}
)

test.skipIf(!surreal)("view saves reject deleted and missing places", () => {
	const results = runQueries(`
		${thumbnailSchema()}
		DEFINE FUNCTION fn::currentContent($items: array) { RETURN ""; };
		CREATE place:7 SET deleted = true, name = "Game", thumbnailVersion = "first";
		LET $name = "Changed";
		LET $description = "New";
		LET $thumbnailVersion = "upload";
		LET $iconVersion = "icon";
		LET $place = place:7;
		${sql("db/places/updateSettings")}
		LET $place = place:8;
		${sql("db/places/updateSettings")}
		SELECT name, thumbnailVersion, customThumbnail, description, iconVersion FROM place;
	`)
	expect(
		results.filter(
			row =>
				typeof row === "object" &&
				row &&
				"published" in row &&
				!row.published
		)
	).toHaveLength(2)
	expect(results.at(-1)).toEqual([
		{
			customThumbnail: false,
			description: [],
			iconVersion: null,
			name: "Game",
			thumbnailVersion: "first",
		},
	])
})
