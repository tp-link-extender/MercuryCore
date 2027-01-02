BEGIN TRANSACTION;
fn::endSessions(SELECT VALUE id FROM $playing WHERE connection = $connection AND out = $place
	AND profileLaunch = crypto::sha256($launch), false);
COMMIT TRANSACTION;
