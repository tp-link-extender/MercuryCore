import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const sql = (name: string): string =>
	readFileSync(join(import.meta.dir, `${name}.surql`), "utf8")
const init = sql("../../init").replaceAll(/^\s*#.*$/gm, "")
const assetSchema = /DEFINE TABLE OVERWRITE asset .+?(?=DEFINE TABLE)/s.exec(
	init
)?.[0]
const audit = /DEFINE FUNCTION OVERWRITE fn::auditLog\(.+?\n\};/s.exec(
	init
)?.[0]
const version = "a".repeat(64)
const previousVersion = "b".repeat(64)

test.skipIf(!surreal)(
	"Pending versioned and older asset types are counted and returned with their versions",
	() => {
		const results = runQueries(`
		${assetSchema}
		CREATE asset:1 SET name="Audio", type=3, visibility="Pending", fileVersion="${version}";
		CREATE asset:2 SET name="Legacy audio", type=3, visibility="Pending";
		CREATE asset:3 SET name="Visible audio", type=3, visibility="Visible";
		CREATE asset:4 SET name="Hat", type=8, visibility="Pending";
		CREATE asset:5 SET name="Mesh", type=4, visibility="Pending", fileVersion="${version}";
		CREATE asset:6 SET name="Script", type=5, visibility="Pending", fileVersion="${version}";
		CREATE asset:7 SET name="Model", type=10, visibility="Pending", fileVersion="${version}";
		LET $limit=10;
		LET $offset=0;
		${sql("pending")}
		LET $asset=asset:1;
		${sql("find")}
	`)
		expect(results.at(-4)).toBe(6)
		expect(results.at(-3)).toMatchObject([
			{ fileVersion: version, id: 1, type: 3 },
			{ id: 2, type: 3 },
			{ id: 4, type: 8 },
			{ fileVersion: version, id: 5, type: 4 },
			{ fileVersion: version, id: 6, type: 5 },
			{ fileVersion: version, id: 7, type: 10 },
		])
		expect(results.at(-1)).toMatchObject([
			{ fileVersion: version, type: 3 },
		])
	}
)

for (const { reviewType, label, canApproveLegacy, canRestoreWithoutReview } of [
	{
		canApproveLegacy: true,
		canRestoreWithoutReview: true,
		label: "audio",
		reviewType: 3,
	},
	{
		canApproveLegacy: false,
		canRestoreWithoutReview: true,
		label: "mesh",
		reviewType: 4,
	},
	{
		canApproveLegacy: false,
		canRestoreWithoutReview: false,
		label: "script",
		reviewType: 5,
	},
	{
		canApproveLegacy: true,
		canRestoreWithoutReview: true,
		label: "model",
		reviewType: 10,
	},
])
	for (const {
		name,
		assetType,
		stored,
		expected,
		visibility,
		decision,
		matched,
	} of [
		{
			assetType: reviewType,
			decision: "Visible",
			expected: version,
			matched: true,
			name: "approving the current version",
			stored: version,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Moderated",
			expected: version,
			matched: true,
			name: "denying the current version",
			stored: version,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Visible",
			expected: previousVersion,
			matched: false,
			name: "approving a stale version",
			stored: version,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Moderated",
			expected: previousVersion,
			matched: false,
			name: "denying a stale version",
			stored: version,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Visible",
			expected: null,
			matched: false,
			name: "omitting the expected version",
			stored: version,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Moderated",
			expected: version,
			matched: false,
			name: "reviewing an asset that has already been approved",
			stored: version,
			visibility: "Visible",
		},
		{
			assetType: reviewType,
			decision: "Visible",
			expected: "legacy",
			matched: canApproveLegacy,
			name: "approving a legacy asset",
			stored: null,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Moderated",
			expected: "legacy",
			matched: true,
			name: "denying a legacy asset",
			stored: null,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Visible",
			expected: "legacy",
			matched: false,
			name: "reviewing a legacy asset after reupload",
			stored: version,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Visible",
			expected: null,
			matched: false,
			name: "omitting the expected legacy version",
			stored: null,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Moderated",
			expected: null,
			matched: true,
			name: "reviewing an asset as a moderator outside the queue",
			stored: version,
			visibility: "Visible",
		},
		{
			assetType: 8,
			decision: "Visible",
			expected: null,
			matched: true,
			name: "reviewing an unversioned asset",
			stored: null,
			visibility: "Pending",
		},
		{
			assetType: 8,
			decision: "Visible",
			expected: "legacy",
			matched: false,
			name: "using a versioned review on an unversioned asset",
			stored: null,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Moderated",
			expected: null,
			matched: false,
			name: "denying an asset without an expected version",
			stored: version,
			visibility: "Pending",
		},
		{
			assetType: reviewType,
			decision: "Visible",
			expected: null,
			matched: canRestoreWithoutReview,
			name: "restoring a moderated asset without review",
			stored: null,
			visibility: "Moderated",
		},
		{
			assetType: reviewType === 3 ? 4 : 3,
			decision: "Visible",
			expected: "legacy",
			matched: false,
			name: "using a versioned review on a different versioned type",
			stored: null,
			visibility: "Pending",
		},
	])
		test.skipIf(!surreal)(`${label}: ${name}`, () => {
			const results = runQueries(`
			${assetSchema}
			DEFINE TABLE auditLog SCHEMALESS;
			${audit}
			CREATE asset:1 SET name="Submission", type=${assetType}, visibility="${visibility}", fileVersion=${stored ? `"${stored}"` : "NONE"};
			CREATE asset:2 SET name="Image", type=1, visibility="${visibility}";
			RELATE asset:1->imageAsset->asset:2;
			LET $asset=asset:1;
			LET $visibility="${decision}";
			LET $assetType=${expected === null ? assetType : reviewType};
			LET $expectedVersion=${JSON.stringify(expected)};
			LET $note="Review";
			LET $user=user:reviewer;
			${sql("visibility")}
			SELECT VALUE visibility FROM asset ORDER BY visibility;
			count(SELECT 1 FROM auditLog);
		`)
			const resultVisibility = matched ? decision : visibility
			expect(results.at(-2)).toEqual([resultVisibility, resultVisibility])
			expect(results.at(-1)).toBe(matched ? 1 : 0)
		})

test.skipIf(!surreal)("staff package records retain a Script version", () => {
	const results = runQueries(`
		${assetSchema}
		LET $id=100;
		LET $name="Package";
		LET $price=10;
		LET $description="";
		LET $childRows=[
			{id: 101, name:"Script", description:[{text:""}], type:5, fileVersion:"${version}", visibility:"Visible", forSale:false},
			{id: 102, name:"Hat", description:[{text:""}], type:8, visibility:"Visible", forSale:false}
		];
		${sql("createPackage").replaceAll(/#.*$/gm, "")}
		SELECT fileVersion, type, visibility, forSale FROM asset ORDER BY type;
	`)
	expect(results.at(-1)).toEqual([
		{
			fileVersion: version,
			forSale: false,
			type: 5,
			visibility: "Visible",
		},
		{ fileVersion: null, forSale: false, type: 8, visibility: "Visible" },
		{ fileVersion: null, forSale: true, type: 32, visibility: "Visible" },
	])
})
