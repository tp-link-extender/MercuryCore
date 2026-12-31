BEGIN TRANSACTION;
LET $render = (SELECT status, created, id FROM render
	WHERE status IN ["Pending", "Rendering"]
		AND type = $renderType
		AND relativeId = $relativeId)[0];
# A queued render that never started, or one still running long after it should have finished, is marked as failed so a retry can submit it again. A render that is merely slow is left alone
IF $render AND (
	($render.status = "Pending" AND $render.created + 5m < time::now())
	OR ($render.status = "Rendering" AND $render.created + 10m < time::now())
) {
	UPDATE $render.id SET status = "Error", downloadHash = NONE, expires = NONE
};
# Read back the task after expiring stale work.
SELECT record::id(id) AS id, status FROM ONLY $render.id;
COMMIT TRANSACTION;
