BEGIN TRANSACTION;
LET $matched = UPDATE $asset SET visibility = $visibility
	WHERE type = $assetType AND IF $expectedVersion = NULL {
		(type NOT IN [3, 4, 5, 10] OR visibility != "Pending")
			AND (type != 5 OR $visibility = "Moderated")
	} ELSE {
		type IN [3, 4, 5, 10] AND visibility = "Pending" AND IF $expectedVersion = "legacy" {
			fileVersion = NONE AND (type NOT IN [4, 5] OR $visibility != "Visible")
		} ELSE {
			fileVersion = $expectedVersion
		}
	}
	RETURN BEFORE;
IF array::len($matched) {
	UPDATE $asset->imageAsset->asset SET visibility = $visibility;
	fn::auditLog("Moderation", $note, $user);
};
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
