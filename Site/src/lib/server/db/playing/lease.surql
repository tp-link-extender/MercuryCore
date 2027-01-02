BEGIN TRANSACTION;
# A renewal can keep a loading Client's slot alive. Only a confirmed host receipt starts its visit, even if retried.
UPDATE $playing SET ping = time::now(), joined = IF $confirm { joined ?? time::now() } ELSE { joined }
	WHERE admitted IS NOT NONE AND active AND connection != NONE AND connection = $connection
		AND (!$confirm OR configured IS NOT NONE)
		AND out = $place AND out.storeLaunch = $launch AND profileLaunch = crypto::sha256($launch)
		AND engine = out.clientVersion AND !(in<-moderation[WHERE active])
		AND fn::canJoinPlace(id, mobile ?? false)
	RETURN VALUE id;
COMMIT TRANSACTION;
