BEGIN TRANSACTION;
LET $matched = UPDATE $place SET thumbnailVisibility = IF $approve { "Visible" } ELSE { "Moderated" }
	WHERE !deleted AND customThumbnail AND thumbnailVisibility = "Pending" AND thumbnailVersion = $version
	RETURN BEFORE;
IF array::len($matched) {
	IF !$approve {
		LET $task = $matched[0].thumbnailTask;
		IF $task {
			UPDATE $task SET status = "Error", downloadHash = NONE, expires = NONE
			WHERE status IN ["Pending", "Rendering"];
		};
		# Keep automatic renders disabled until an explicit rerender succeeds.
		UPDATE $place SET thumbnailTask = NONE, thumbnailVersion = NONE;
	};
	fn::auditLog("Moderation", $note, $reviewer);
};
RETURN array::len($matched) > 0;
COMMIT TRANSACTION;
