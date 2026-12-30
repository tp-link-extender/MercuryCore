BEGIN TRANSACTION;
LET $previous = $account.avatarRender;
LET $accepted = UPDATE $account SET avatarRender = $version, avatarModel = $model
	WHERE avatarTask = $render AND $render.status IN ["Pending", "Rendering"] RETURN VALUE id;
IF array::len($accepted) {
	UPDATE $render SET status = "Completed", completed = time::now();
} ELSE {
	UPDATE $render SET status = "Error" WHERE status IN ["Pending", "Rendering"];
};
RETURN { published: array::len($accepted) > 0, previous: $previous };
COMMIT TRANSACTION;
