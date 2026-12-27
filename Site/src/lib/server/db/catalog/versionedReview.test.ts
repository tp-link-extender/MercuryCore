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
const token = "c".repeat(20)
const previousToken = "d".repeat(20)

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

interface Decision {
	decision: "Moderated" | "Visible"
	expected: string | null
	matched: boolean
	name: string
	stored: string | null
	type: number
	version: string | null
	visibility: string
}

const pendingCase = Object.freeze({
	decision: "Visible",
	expected: token,
	matched: true,
	stored: token,
	version: null,
	visibility: "Pending",
} as const)

const reviewTypes = [
	{ label: "decal", type: 13, version: null },
	{ label: "audio", type: 3, version },
	{ label: "mesh", type: 4, version },
	{ label: "script", type: 5, version },
	{ label: "model", type: 10, version },
]
const decisions: Decision[] = []
for (const { label, ...asset } of reviewTypes)
	for (const change of [
		{ name: "approving the submission shown" },
		{
			decision: "Moderated" as const,
			name: "denying the submission shown",
		},
		{
			expected: previousToken,
			matched: false,
			name: "approving a stale one",
		},
		{
			decision: "Moderated" as const,
			expected: previousToken,
			matched: false,
			name: "denying a stale one",
		},
		{ expected: "none", name: "approving without a token", stored: null },
		{
			expected: "none",
			matched: false,
			name: "approving one changed since it had no token",
		},
		{ expected: null, matched: false, name: "omitting the token" },
		{
			expected: null,
			matched: false,
			name: "omitting the token of an asset without one",
			stored: null,
		},
		{
			decision: "Moderated" as const,
			matched: false,
			name: "reviewing one that is already approved",
			visibility: "Visible",
		},
		{
			decision: "Moderated" as const,
			expected: null,
			name: "moderating a visible asset outside the queue",
			visibility: "Visible",
		},
		{
			expected: null,
			matched: asset.type !== 5,
			name: "restoring a moderated asset outside the queue",
			visibility: "Moderated",
		},
	])
		decisions.push({
			...pendingCase,
			...asset,
			...change,
			name: `${label}: ${change.name}`,
		})
// Meshes and scripts from before versioned uploads have nothing to preview, so they can only be denied
for (const { label, type } of reviewTypes)
	for (const decision of ["Visible", "Moderated"] as const)
		decisions.push({
			...pendingCase,
			decision,
			expected: "none",
			matched: decision === "Moderated" || (type !== 4 && type !== 5),
			name: `${label}: setting an unversioned one to ${decision}`,
			stored: null,
			type,
		})

for (const item of decisions)
	test.skipIf(!surreal)(item.name, () => {
		const results = runQueries(`
			${assetSchema}
			DEFINE TABLE auditLog SCHEMALESS;
			${audit}
			CREATE asset:1 SET name="Submission", type=${item.type}, visibility="${item.visibility}", fileVersion=${JSON.stringify(item.version)} ?? NONE, reviewToken=${JSON.stringify(item.stored)} ?? NONE;
			CREATE asset:2 SET name="Image", type=1, visibility="${item.visibility}";
			RELATE asset:1->imageAsset->asset:2;
			LET $asset=asset:1;
			LET $visibility="${item.decision}";
			LET $assetType=${item.type};
			LET $expectedToken=${JSON.stringify(item.expected)};
			LET $note="Review";
			LET $user=user:reviewer;
			${sql("visibility")}
			SELECT VALUE visibility FROM asset ORDER BY visibility;
			count(SELECT 1 FROM auditLog);
		`)
		const visibility = item.matched ? item.decision : item.visibility
		expect(results.at(-2)).toEqual([visibility, visibility])
		expect(results.at(-1)).toBe(item.matched ? 1 : 0)
	})

for (const forSale of [true, false])
	test.skipIf(!surreal)(
		`staff package forSale=${forSale} keeps versioned and regular children offsale`,
		() => {
			const results = runQueries(`
		${assetSchema}
		LET $id=100;
		LET $name="Package";
		LET $price=10;
		LET $forSale=${forSale};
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
				{
					fileVersion: null,
					forSale: false,
					type: 8,
					visibility: "Visible",
				},
				{ fileVersion: null, forSale, type: 32, visibility: "Visible" },
			])
		}
	)
