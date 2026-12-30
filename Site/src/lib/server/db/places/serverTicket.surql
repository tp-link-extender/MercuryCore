UPDATE $place SET runtimeTicket = rand::id(32), storeLaunch = $launch ?? NONE
	WHERE !deleted AND (purgeUntil IS NONE OR purgeUntil <= time::now()) RETURN VALUE runtimeTicket;
