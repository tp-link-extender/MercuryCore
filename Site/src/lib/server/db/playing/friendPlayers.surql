# A join claim is insufficient. Both the caller and the other players must have been admitted.
LET $me = (SELECT VALUE in FROM $actor WHERE out = $place AND active AND joined IS NOT NONE AND out.storeLaunch IS NOT NONE AND profileLaunch = crypto::sha256(out.storeLaunch) AND !out.deleted AND out.runtimeTicket = $serverTicket AND !(in<-moderation[WHERE active]))[0];
IF $me IS NONE { NONE } ELSE {
	LET $peers = SELECT VALUE in FROM $place<-playing
	WHERE active AND joined IS NOT NONE AND out.storeLaunch IS NOT NONE AND profileLaunch = crypto::sha256(out.storeLaunch) AND !(in<-moderation[WHERE active]);
	RETURN [
	(SELECT record::id(id) AS account, username FROM $peers),
	(SELECT record::id(out) AS account, record::id(id) AS version, "sent" AS state FROM $me->request WHERE out IN $peers),
	(SELECT record::id(in) AS account, record::id(id) AS version, "incoming" AS state FROM $me<-request WHERE in IN $peers),
	(SELECT record::id(out) AS account, record::id(id) AS version, "friend" AS state FROM $me->friends WHERE out IN $peers),
	(SELECT record::id(in) AS account, record::id(id) AS version, "friend" AS state FROM $me<-friends WHERE in IN $peers),
	record::id($me)
	];
};
