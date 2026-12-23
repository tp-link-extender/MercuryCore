import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { runQueries, surreal } from "../testDatabase.ts"

const query = readFileSync(join(import.meta.dir, "reupload.surql"), "utf8")
	.replaceAll(/^\s*#.*$/gm, "")
	.trim()

for (const { visibility, allowModerated, stored } of [
	{ allowModerated: false, stored: true, visibility: "Visible" },
	{ allowModerated: false, stored: true, visibility: "Pending" },
	{ allowModerated: false, stored: false, visibility: "Moderated" },
	{ allowModerated: true, stored: true, visibility: "Moderated" },
	{ allowModerated: true, stored: false, visibility: undefined },
])
	test.skipIf(!surreal)(
		`reuploading a ${visibility ?? "purged"} asset ${stored ? "sends" : "does not send"} it and its texture to review${allowModerated ? " for a moderator" : ""}`,
		() => {
			const results = runQueries(`
			DEFINE TABLE asset;
			DEFINE TABLE auditLog;
			DEFINE TABLE imageAsset;
			DEFINE FUNCTION fn::auditLog($action: string, $note: string, $user: any) {
				CREATE auditLog SET note = $note;
			};
			${
				visibility
					? `CREATE asset:1, asset:2 SET visibility = "${visibility}";
						RELATE asset:1->imageAsset->asset:2;`
					: ""
			}
			LET $asset = asset:1;
			LET $allowModerated = ${allowModerated};
			LET $note = "Reupload";
			LET $user = NONE;
			LET $visibility = "Pending";
			${query}
			SELECT VALUE visibility FROM asset;
			count(SELECT * FROM auditLog);
		`)
			const expected = stored ? "Pending" : visibility
			expect(results.at(-4)).toBe(stored)
			expect(results.at(-2)).toEqual(expected ? [expected, expected] : [])
			expect(results.at(-1)).toBe(stored ? 1 : 0)
		}
	)
