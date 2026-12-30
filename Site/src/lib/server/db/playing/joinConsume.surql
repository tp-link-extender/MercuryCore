BEGIN TRANSACTION;
# The session may have ended since its details were checked
IF record::exists($playing) {
	UPDATE $playing.out SET lastSlotTaken = time::now() RETURN NONE;

	# A client that took too long to load may have lost its slot to someone else since it claimed the ticket
	LET $full = fn::placeFull($playing.out, $playing.in);
	# Recheck the host credential under the same place write lock as rotation.
	# Older bearer-only joins without either credential cannot open profiles.
	LET $host = SELECT runtimeTicket, storeLaunch FROM ONLY $playing.out;
	LET $studio = $serverTicket != NONE AND $serverTicket != NULL;
	LET $rcc = $rccLaunch != NONE AND $rccLaunch != NULL;
	UPDATE $playing SET joined = time::now(), ping = time::now(),
		profileLaunch = IF ($studio OR $rcc) AND $host.storeLaunch != NONE { crypto::sha256($host.storeLaunch) } ELSE { NONE }
		WHERE fn::canJoinPlace(id, mobile ?? false) AND !$full AND (!$studio OR $host.runtimeTicket = $serverTicket)
			AND (!$rcc OR $host.storeLaunch = $rccLaunch)
			AND claimed IS NOT NONE AND joined IS NONE AND created > time::now() - 1h
		RETURN VALUE id
} ELSE {
	[]
};
COMMIT TRANSACTION;
