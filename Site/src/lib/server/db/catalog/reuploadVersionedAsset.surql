BEGIN TRANSACTION;
LET $matched = UPDATE $asset SET fileVersion = $version, reviewToken = rand::id(), visibility = $visibility
	WHERE type = $assetType AND name = $expectedName AND visibility = $expectedVisibility
		AND fileVersion = (IF $expectedVersion = NULL { NONE } ELSE { $expectedVersion })
	RETURN BEFORE;
IF array::len($matched) {
	IF $assetType IN [4, 10] {
		UPDATE render SET status = "Error", downloadHash = NONE, expires = NONE
			WHERE relativeId = record::id($asset) AND type = (IF $assetType = 4 { "Mesh" } ELSE { "Model" })
				AND status IN ["Pending", "Rendering"];
	};
	fn::auditLog("Upload", $note, $user);
};
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
