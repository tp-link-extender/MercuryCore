BEGIN TRANSACTION;
LET $matched = UPDATE $asset SET visibility = $visibility
	WHERE type = $assetType AND IF $expectedToken = NULL {
		visibility != "Pending" AND (type != 5 OR $visibility = "Moderated")
	} ELSE {
		visibility = "Pending"
			AND reviewToken = (IF $expectedToken = "none" { NONE } ELSE { $expectedToken })
			AND (type NOT IN [4, 5] OR fileVersion != NONE OR $visibility != "Visible")
	}
	RETURN BEFORE;
IF array::len($matched) {
	UPDATE $asset->imageAsset->asset SET visibility = $visibility;
	fn::auditLog("Moderation", $note, $user);
};
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
