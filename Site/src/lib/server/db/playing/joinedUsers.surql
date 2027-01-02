SELECT record::id(in) AS id, in.permissionLevel AS permissionLevel
FROM $place<-playing
WHERE claimed IS NOT NONE AND joined IS NOT NONE
	AND created > time::now() - 1d AND ping > time::now() - 35s
	AND !out.deleted AND !(in<-moderation[WHERE active]) AND out.storeLaunch != NONE
	AND profileLaunch = crypto::sha256(out.storeLaunch);
