import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { runQueries, surreal } from "./db/testDatabase.ts"
import { placeThumbnailPath } from "./images.ts"
import { buildLoadscript } from "./loadscript.ts"
import { InvalidThumbnailError, savePlaceThumbnail } from "./placeThumbnail.ts"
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
		expect(script).toContain("CompletedPlace\\n")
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

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#.*$/gm,
		""
	)

test.skipIf(!surreal)(
	"only the current place render can download and publish before expiry",
	() => {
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
		const results = runQueries(`
		${placeSchema}
		${renderSchema}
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
