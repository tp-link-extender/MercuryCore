import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8").replaceAll(
		/#.*$/gm,
		""
	)
const init = sql("../../init")
const schema = ["asset", "imageAsset", "render"]
	.map(
		table =>
			new RegExp(
				`DEFINE TABLE OVERWRITE ${table} .+?(?=DEFINE TABLE)`,
				"s"
			).exec(init)?.[0]
	)
	.join("")
const functions = ["auditLog", "currentContent"]
	.map(
		name =>
			new RegExp(
				`DEFINE FUNCTION OVERWRITE fn::${name}\\(.+?\\n\\};`,
				"s"
			).exec(init)?.[0]
	)
	.join("")
const oldVersion = "a".repeat(64)
const newVersion = "b".repeat(64)

const update = (
	asset: number,
	name: string,
	description: string,
	review = true
): string => `
	LET $asset = asset:${asset};
	LET $name = "${name}";
	LET $description = "${description}";
	LET $forSale = false;
	LET $price = 5;
	LET $review = ${review};
	LET $editId = NULL;
	${sql("update")}
`

test.skipIf(!surreal)(
	"a pending Limited edit blocks conflicting writes and publishes only the confirmed details",
	() => {
		const results = runQueries(`
		${schema}
		${functions}
		CREATE asset:1 SET name = "Face", type = 18, visibility = "Visible", price = 10;
		LET $asset = asset:1;
		LET $pending = { editId: "first", price: 21, enabled: true };
		${sql("stageSale")}
		LET $pending = { editId: "other", price: 99 };
		${sql("stageSale")}
		${update(1, "Unrelated", "", false)}
		LET $before = (SELECT name, price, forSale, pendingSale.editId AS edit FROM ONLY asset:1);
		LET $editId = "first";
		${sql("cancelSale")}
		LET $cancelled = (SELECT name, price, forSale FROM ONLY asset:1);
		${sql("stageSale")}
		${sql("cancelSale")}
		LET $editId = "other";
		LET $name = "New face";
		LET $price = 99;
		LET $forSale = NULL;
		${sql("update")}
		RETURN [$before, $cancelled, (SELECT name, price, originalPrice, forSale, pendingSale FROM ONLY asset:1)];
	`)
		expect(results.at(-1)).toEqual([
			{ edit: "first", forSale: false, name: "Face", price: 10 },
			{ forSale: true, name: "Face", price: 10 },
			{
				forSale: true,
				name: "New face",
				originalPrice: 10,
				pendingSale: null,
				price: 99,
			},
		])
		expect(results).toContainEqual(["first"])
	}
)
test.skipIf(!surreal)(
	"RTV keeps the original price across edits, including legacy and free items",
	() => {
		const results = runQueries(`
		${schema}
		${functions}
		CREATE asset:1 SET name = "Face", type = 18, visibility = "Visible", price = 0;
		CREATE asset:2 SET name = "Face", type = 18, visibility = "Visible", price = 12, originalPrice = 10;
		${update(1, "Face", "", false)}
		${update(2, "Face", "", false)}
		LET $assets = [asset:1, asset:2];
		${sql("../tradeAssets")}
	`)
		expect(results.at(-1)).toEqual([
			{ id: 1, name: "Face", originalPrice: 0, type: 18 },
			{ id: 2, name: "Face", originalPrice: 10, type: 18 },
		])
	}
)

const reupload = (asset: number): string => `
	LET $asset = asset:${asset};
	LET $allowModerated = false;
	LET $visibility = "Pending";
	${sql("reupload")}
`
const versioned = `
	LET $asset = asset:1;
	LET $expectedName = "Item";
	LET $expectedVisibility = "Pending";
	LET $expectedVersion = "${oldVersion}";
	LET $version = "${newVersion}";
	LET $visibility = "Pending";
	${sql("reuploadVersionedAsset")}
`

for (const { name, change, type = 13, stale } of [
	{ change: "", name: "nothing", stale: false },
	{ change: update(1, "Item", "Text"), name: "only the price", stale: false },
	{ change: update(1, "Swapped", "Text"), name: "the name", stale: true },
	{
		change: update(1, "Item", "Swapped"),
		name: "the description",
		stale: true,
	},
	{
		change: update(1, "Swapped", "Text", false),
		name: "the name, by staff",
		stale: true,
	},
	{
		change: update(2, "Swapped", ""),
		name: "the texture's name",
		stale: true,
	},
	{ change: reupload(1), name: "the image", stale: true },
	{ change: reupload(2), name: "the texture", stale: true },
	{
		change: `LET $asset = asset:1; LET $review = true; LET $renderType = NULL; ${sql("reuploadSaved")}`,
		name: "the saved files",
		stale: true,
	},
	{ change: versioned, name: "the file version", stale: true, type: 3 },
	{
		change: `${versioned}
			LET $expectedVersion = "${newVersion}";
			LET $version = "${oldVersion}";
			${sql("restoreVersionedReupload")}`,
		name: "the file version, which is then restored",
		stale: true,
		type: 3,
	},
])
	for (const token of [undefined, "c".repeat(20)])
		test.skipIf(!surreal)(
			`changing ${name} after the queue loads ${stale ? "refuses" : "keeps"} the review of an asset ${token ? "with" : "without"} a token`,
			() => {
				const results = runQueries(`
				${schema}
				DEFINE TABLE auditLog SCHEMALESS;
				DEFINE TABLE user SCHEMALESS;
				${functions}
				CREATE asset:1 SET name = "Item", type = ${type}, visibility = "Pending", description = [{ text: "Text" }],
					fileVersion = ${type === 3 ? `"${oldVersion}"` : "NONE"}, reviewToken = ${token ? `"${token}"` : "NONE"};
				CREATE asset:2 SET name = "Texture", type = 1, visibility = "Pending", description = [{ text: "" }];
				RELATE asset:1->imageAsset->asset:2;
				LET $user = user:owner;
				LET $note = "Change";
				LET $assetType = ${type};
				LET $limit = 10;
				LET $offset = 0;
				LET $shown = (SELECT VALUE reviewToken FROM ONLY asset:1) ?? "none";
				${change}
				LET $asset = asset:1;
				LET $visibility = "Visible";
				LET $expectedToken = $shown;
				${sql("visibility")}
				LET $first = (SELECT VALUE visibility FROM ONLY asset:1);
				LET $expectedToken = (SELECT VALUE reviewToken FROM ONLY asset:1) ?? "none";
				${sql("visibility")}
				RETURN { afterStale: $first, afterReload: (SELECT VALUE visibility FROM asset:1, asset:2) };
			`)
				expect(results.at(-1)).toEqual({
					afterReload: ["Visible", "Visible"],
					afterStale: stale ? "Pending" : "Visible",
				})
			}
		)

for (const renderType of ["Clothing", "Model", "Head", "LeftArm"])
	test.skipIf(!surreal)(
		`a saved reupload stops only its own unfinished ${renderType} renders`,
		() => {
			const results = runQueries(`
		${schema}
		LET $renderType = "${renderType}";
		CREATE render:a SET relativeId = 1, type = $renderType, status = "Rendering";
		CREATE render:b SET relativeId = 1, type = $renderType, status = "Completed";
		CREATE render:c SET relativeId = 2, type = $renderType, status = "Pending";
		CREATE render:d SET relativeId = 1, type = "Place", status = "Pending";
		CREATE asset:1 SET name = "Shirt", type = 11;
		LET $asset = asset:1;
		LET $review = true;
		${sql("reuploadSaved")}
		SELECT id, status FROM render ORDER BY id;
	`)
			expect(results.at(-1)).toMatchObject([
				{ status: "Error" },
				{ status: "Completed" },
				{ status: "Pending" },
				{ status: "Pending" },
			])
		}
	)

for (const { visibility, review, expected } of [
	{ expected: "Pending", review: true, visibility: "Visible" },
	{ expected: "Moderated", review: true, visibility: "Moderated" },
	{ expected: "Visible", review: false, visibility: "Visible" },
])
	test.skipIf(!surreal)(
		`an item made ${visibility} while its ${review ? "" : "approved "}reupload was being saved ends up ${expected}`,
		() => {
			const results = runQueries(`
			${schema}
			CREATE asset:1 SET name = "Item", type = 13, visibility = "${visibility}";
			CREATE asset:2 SET name = "Texture", type = 1, visibility = "${visibility}";
			RELATE asset:1->imageAsset->asset:2;
			LET $asset = asset:1;
			LET $review = ${review};
			LET $renderType = NULL;
			${sql("reuploadSaved")}
			SELECT VALUE visibility FROM asset;
		`)
			expect(results.at(-1)).toEqual([expected, expected])
		}
	)
