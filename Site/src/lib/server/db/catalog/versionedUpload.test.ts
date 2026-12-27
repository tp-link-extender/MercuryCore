import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8")
const init = sql("../../init").replaceAll(/#.*$/gm, "")
const assetSchema = /DEFINE TABLE OVERWRITE asset .+?(?=DEFINE TABLE)/s.exec(
	init
)?.[0]
const imageAssetSchema =
	/DEFINE TABLE OVERWRITE imageAsset .+?(?=DEFINE TABLE)/s.exec(init)?.[0]
const renderSchema = /DEFINE TABLE OVERWRITE render .+?(?=DEFINE TABLE)/s.exec(
	init
)?.[0]
const audit = /DEFINE FUNCTION OVERWRITE fn::auditLog\(.+?\n\};/s.exec(
	init
)?.[0]
const oldVersion = "a".repeat(64)
const newVersion = "b".repeat(64)

test.skipIf(!surreal)(
	"image-backed creation preserves the chosen sale status and leaves the texture off sale",
	() => {
		const query = sql("createAsset").replaceAll(/#.*$/gm, "")
		const results = runQueries(`
		${assetSchema}
		${imageAssetSchema}
		LET $assetType = 13;
		LET $description = "";
		LET $name = "Decal";
		LET $price = 10;
		LET $visibility = "Pending";
		LET $forSale = true;
		LET $id = 100;
		LET $imageAssetId = 200;
		${query}
		LET $forSale = false;
		LET $id = 101;
		LET $imageAssetId = 201;
		${query}
		SELECT forSale, price, ->imageAsset->asset.forSale AS textureForSale FROM asset WHERE type = 13 ORDER BY id;
	`)
		expect(results.at(-1)).toEqual([
			{ forSale: true, price: 10, textureForSale: [false] },
			{ forSale: false, price: 10, textureForSale: [false] },
		])
	}
)

test.skipIf(!surreal)(
	"model publication survives a lost acknowledgement and is scoped to its creator",
	() => {
		const results = runQueries(`
		${assetSchema}
		LET $assetType = 10;
		LET $version = "${newVersion}";
		LET $id = 123456789;
		LET $description = "";
		LET $name = "Tree";
		LET $price = 1;
		LET $visibility = "Pending";
		LET $publicationKey = "alice:one";
		LET $publicationHash = "${oldVersion}";
		${sql("createSingleAsset")}
		${sql("modelPublication")}
		LET $publicationKey = "bob:one";
		${sql("modelPublication")}
	`)
		expect(results.at(-3)).toEqual([
			{
				id: 123456789,
				publicationHash: oldVersion,
				visibility: "Pending",
			},
		])
		expect(results.at(-1)).toEqual([])
	}
)

for (const { assetType, assetName } of [
	{ assetName: "Audio", assetType: 3 },
	{ assetName: "Mesh", assetType: 4 },
	{ assetName: "Script", assetType: 5 },
	{ assetName: "Model", assetType: 10 },
]) {
	test.skipIf(!surreal)(
		`${assetName} creation stores one asset with a content hash and no texture`,
		() => {
			const results = runQueries(`
		${assetSchema}
		LET $assetType = ${assetType};
		LET $version = "${newVersion}";
		LET $id = 100;
		LET $description = "Audio";
		LET $name = "Tone";
		LET $price = 10;
		LET $forSale = false;
		LET $visibility = "Pending";
		${sql("createSingleAsset")}
		SELECT fileVersion, forSale, name, price, type, visibility, count(->imageAsset->asset) AS images FROM asset;
		CREATE asset:101 SET name="Legacy asset", type=${assetType}, visibility="Visible";
		LET $limit=10;
		LET $offset=0;
		${sql("pending")}
		LET $asset=asset:100;
		${sql("check")}
	`)
			expect(results.at(-8)).toMatchObject([
				{
					fileVersion: newVersion,
					forSale: false,
					images: 0,
					name: "Tone",
					price: 10,
					type: assetType,
					visibility: "Pending",
				},
			])
			expect(results.at(-4)).toBe(1)
			expect(results.at(-3)).toMatchObject([
				{ fileVersion: newVersion, id: 100, type: assetType },
			])
			expect(results.at(-1)).toMatchObject([
				{
					fileVersion: newVersion,
					name: "Tone",
					type: assetType,
					visibility: "Pending",
				},
			])
		}
	)

	for (const scenario of [
		{
			expected: null,
			expectedVisibility: "Visible",
			name: "legacy asset becomes versioned",
			stored: null,
			type: assetType,
			updated: true,
			visibility: "Visible",
		},
		{
			expected: oldVersion,
			expectedVisibility: "Visible",
			name: "current version can be replaced",
			stored: oldVersion,
			type: assetType,
			updated: true,
			visibility: "Visible",
		},
		{
			expected: oldVersion,
			expectedName: "Former name",
			expectedVisibility: "Visible",
			name: "concurrent rename prevents stale replacement",
			stored: oldVersion,
			type: assetType,
			updated: false,
			visibility: "Visible",
		},
		{
			expected: newVersion,
			expectedVisibility: "Visible",
			name: "stale version cannot be replaced",
			stored: oldVersion,
			type: assetType,
			updated: false,
			visibility: "Visible",
		},
		{
			expected: oldVersion,
			expectedVisibility: "Visible",
			name: "concurrent moderation prevents stale replacement",
			stored: oldVersion,
			type: assetType,
			updated: false,
			visibility: "Moderated",
		},
		{
			expected: null,
			expectedVisibility: "Visible",
			name: "a different asset type cannot acquire its version",
			stored: null,
			type: assetType === 3 ? 4 : 3,
			updated: false,
			visibility: "Visible",
		},
	])
		test.skipIf(!surreal)(`${assetName}: ${scenario.name}`, () => {
			const results = runQueries(`
			${assetSchema}
			${renderSchema}
			CREATE render:task SET relativeId=1, type="${assetType === 4 ? "Mesh" : "Model"}", status="Rendering";
			DEFINE TABLE auditLog SCHEMALESS;
			${audit}
			CREATE asset:1 SET name="Asset", type=${scenario.type}, visibility="${scenario.visibility}", fileVersion=${scenario.stored ? `"${scenario.stored}"` : "NONE"};
			LET $asset = asset:1;
			LET $assetType = ${assetType};
			LET $version = "${newVersion}";
			LET $expectedVersion = ${JSON.stringify(scenario.expected)};
			LET $expectedName = "${scenario.expectedName ?? "Asset"}";
			LET $expectedVisibility = "${scenario.expectedVisibility}";
			LET $visibility = "Pending";
			LET $note = "Upload";
			LET $user = user:owner;
			${sql("reuploadVersionedAsset")}
			SELECT fileVersion, visibility FROM asset:1;
			SELECT VALUE status FROM render:task;
			count(SELECT 1 FROM auditLog);
		`)
			const version = scenario.updated ? newVersion : scenario.stored
			expect(results.at(-3)).toMatchObject([
				{
					fileVersion: version,
					visibility: scenario.updated
						? "Pending"
						: scenario.visibility,
				},
			])
			expect(results.at(-2)).toEqual([
				scenario.updated && (assetType === 4 || assetType === 10)
					? "Error"
					: "Rendering",
			])
			expect(results.at(-1)).toBe(scenario.updated ? 1 : 0)
		})
}

for (const { currentVisibility, currentVersion, restored } of [
	{
		currentVersion: newVersion,
		currentVisibility: "Pending",
		restored: true,
	},
	{
		currentVersion: newVersion,
		currentVisibility: "Visible",
		restored: false,
	},
	{
		currentVersion: oldVersion,
		currentVisibility: "Pending",
		restored: false,
	},
])
	test.skipIf(!surreal)(
		`failed publication restores metadata only if the attempted replacement is still current: ${currentVisibility} ${currentVersion}`,
		() => {
			const results = runQueries(`
			${assetSchema}
			CREATE asset:1 SET name="Asset", type=4, visibility="${currentVisibility}", fileVersion="${currentVersion}";
			LET $asset=asset:1;
			LET $assetType=4;
			LET $expectedVersion="${newVersion}";
			LET $expectedVisibility="Pending";
			LET $visibility="Visible";
			LET $version=NULL;
			${sql("restoreVersionedReupload")}
			SELECT fileVersion, visibility FROM asset:1;
		`)
			expect(results.at(-1)).toEqual([
				{
					fileVersion: restored ? null : currentVersion,
					visibility: restored ? "Visible" : currentVisibility,
				},
			])
		}
	)

test.skipIf(!surreal)(
	"staff can publish regular and versioned assets offsale without changing their price or visibility",
	() => {
		const create = sql("createSingleAsset")
		const results = runQueries(`
		${assetSchema}
		LET $name = "Staff asset";
		LET $description = "";
		LET $price = 25;
		LET $visibility = "Visible";
		LET $forSale = false;
		LET $id = 100;
		LET $assetType = 17;
		LET $version = NULL;
		${create}
		LET $id = 101;
		LET $assetType = 10;
		LET $version = "${newVersion}";
		${create}
		SELECT fileVersion, forSale, price, visibility FROM asset ORDER BY id;
	`)
		expect(results.at(-1)).toEqual([
			{
				fileVersion: null,
				forSale: false,
				price: 25,
				visibility: "Visible",
			},
			{
				fileVersion: newVersion,
				forSale: false,
				price: 25,
				visibility: "Visible",
			},
		])
	}
)

test.skipIf(!surreal)("staff single assets are visible and unversioned", () => {
	const results = runQueries(`
		${assetSchema}
		LET $assetType = 8;
		LET $version = NULL;
		LET $id = 100;
		LET $description = "Staff asset";
		LET $name = "Hat";
		LET $price = 10;
		LET $visibility = "Visible";
		${sql("createSingleAsset")}
		SELECT fileVersion, forSale, name, price, type, visibility, count(->imageAsset->asset) AS images FROM asset;
	`)
	expect(results.at(-1)).toMatchObject([
		{
			fileVersion: null,
			forSale: true,
			images: 0,
			name: "Hat",
			price: 10,
			type: 8,
			visibility: "Visible",
		},
	])
})
