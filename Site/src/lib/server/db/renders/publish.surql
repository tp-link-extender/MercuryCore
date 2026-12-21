BEGIN TRANSACTION;
LET $previous = $place.thumbnailVersion;
LET $accepted = UPDATE $place SET customThumbnail = false, thumbnailVisibility = NONE, thumbnailUploader = NONE,
	thumbnailSubmitted = NONE, thumbnailVersion = $version, thumbnailTask = NONE
	WHERE !deleted AND thumbnailTask = $render
		AND $render.status IN ["Pending", "Rendering"] AND $render.expires > time::now()
	RETURN VALUE id;
IF array::len($accepted) {
	UPDATE $render SET status = "Completed", completed = time::now(), downloadHash = NONE, expires = NONE;
} ELSE {
	UPDATE $render SET status = "Error", downloadHash = NONE, expires = NONE
	WHERE type = "Place" AND status IN ["Pending", "Rendering"];
};
RETURN { published: array::len($accepted) > 0, previous: $previous };
COMMIT TRANSACTION;
