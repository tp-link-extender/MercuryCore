BEGIN TRANSACTION;
IF $renderType = "Place" {
	UPDATE render SET status = "Error" WHERE type = "Place" AND relativeId = $relativeId
		AND status IN ["Pending", "Rendering"]
};
LET $render = CREATE ONLY render CONTENT {
	relativeId: $relativeId,
	type: $renderType,
	downloadTicket: $downloadTicket,
};

record::id($render.id);
COMMIT TRANSACTION;
