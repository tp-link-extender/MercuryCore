BEGIN TRANSACTION;
LET $saved = UPDATE $place SET name = $name WHERE !deleted RETURN BEFORE;
LET $previous = $saved[0];

IF $previous {
	IF $iconVersion {
		UPDATE $place SET iconVersion = $iconVersion;
	};

	IF $thumbnailVersion {
		LET $task = $previous.thumbnailTask;
		IF $task {
			UPDATE $task SET status = "Error", downloadHash = NONE, expires = NONE
			WHERE status IN ["Pending", "Rendering"];
		};
		UPDATE $place SET thumbnailVersion = $thumbnailVersion, customThumbnail = true, thumbnailTask = NONE,
			thumbnailUploader = $uploader,
			thumbnailSubmitted = time::now(),
			thumbnailVisibility = IF $autoApprove { "Visible" } ELSE { "Pending" };
	};

	LET $new = $description ?? "";
	IF fn::currentContent($previous.description) != $new {
		UPDATE $place SET description += { text: $new };
	};
};
RETURN {
	published: array::len($saved) > 0,
	previous: $previous.thumbnailVersion,
	previousIcon: $previous.iconVersion,
};
COMMIT TRANSACTION;
