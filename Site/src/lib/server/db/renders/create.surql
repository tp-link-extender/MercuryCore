BEGIN TRANSACTION;
LET $targetPlace = IF $renderType = "Place" { type::record("place", $relativeId) };
LET $previous = $targetPlace.thumbnailTask;
# A new place file supersedes even a manual render that has already downloaded the old file.
IF $targetPlace {
	UPDATE render SET status = "Error", downloadHash = NONE, expires = NONE
	WHERE type = "Place" AND relativeId = $relativeId AND status IN ["Pending", "Rendering"];
};
IF $automatic AND $targetPlace.customThumbnail {
	IF $previous { UPDATE $targetPlace SET thumbnailTask = NONE };
	false
} ELSE {
	LET $render = CREATE ONLY render CONTENT {
		relativeId: $relativeId,
		type: $renderType,
		downloadHash: $downloadHash ?? NONE,
		expires: IF $renderType = "Place" { time::now() + 5m },
	};

	IF $renderType = "Place" {
		LET $reserved = UPDATE $targetPlace SET thumbnailTask = $render.id WHERE !deleted RETURN VALUE id;
		IF !array::len($reserved) { THROW "Place is unavailable" };
	};

	record::id($render.id);
};
COMMIT TRANSACTION;
