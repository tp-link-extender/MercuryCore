BEGIN TRANSACTION;
LET $render = CREATE ONLY render CONTENT {
	relativeId: $relativeId,
	type: $renderType,
	downloadHash: $downloadHash ?? NONE,
	expires: IF $renderType = "Place" { time::now() + 5m },
};

IF $renderType = "Place" {
	LET $place = type::record("place", $relativeId);
	LET $previous = $place.thumbnailTask;
	IF $previous {
		UPDATE $previous SET status = "Error", downloadHash = NONE, expires = NONE
		WHERE status IN ["Pending", "Rendering"];
	};
	LET $reserved = UPDATE $place SET thumbnailTask = $render.id WHERE !deleted RETURN VALUE id;
	IF !array::len($reserved) { THROW "Place is unavailable" };
};

record::id($render.id);
COMMIT TRANSACTION;
