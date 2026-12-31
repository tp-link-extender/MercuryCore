BEGIN TRANSACTION;
LET $targetPlace = IF $renderType = "Place" { type::record("place", $relativeId) };
LET $previous = $targetPlace.thumbnailTask;
# A new place file supersedes even a manual render that has already downloaded the old file.
IF $previous {
	UPDATE $previous SET status = "Error", downloadHash = NONE, expires = NONE
	WHERE status IN ["Pending", "Rendering"];
};
LET $versionedAsset = IF $renderType IN ["Mesh", "Model"] AND $fileVersion != NULL { type::record("asset", $relativeId) };
IF $versionedAsset AND ($versionedAsset.fileVersion != $fileVersion
	OR ($renderType = "Mesh" AND ($versionedAsset.type != 4 OR $versionedAsset.visibility = "Moderated"))
	OR ($renderType = "Model" AND ($versionedAsset.type != 10 OR $versionedAsset.visibility != "Visible"))) {
	false
} ELSE IF $automatic AND $targetPlace.customThumbnail {
	IF $previous { UPDATE $targetPlace SET thumbnailTask = NONE };
	false
} ELSE {
	LET $render = CREATE ONLY render CONTENT {
		relativeId: $relativeId,
		type: $renderType,
		downloadHash: $downloadHash ?? NONE,
		fileVersion: IF $renderType IN ["Mesh", "Model"] { $fileVersion ?? NONE },
		expires: IF $renderType = "Place" OR ($renderType IN ["Mesh", "Model"] AND $downloadHash) { time::now() + 5m },
	};

	IF $renderType = "Place" {
		LET $reserved = UPDATE $targetPlace SET thumbnailTask = $render.id WHERE !deleted RETURN VALUE id;
		IF !array::len($reserved) { THROW "Place is unavailable" };
	};
	IF $renderType = "Avatar" {
		LET $account = type::record("user", $relativeId);
		UPDATE $account SET avatarTask = $render.id RETURN NONE;
	};

	record::id($render.id);
};
COMMIT TRANSACTION;
