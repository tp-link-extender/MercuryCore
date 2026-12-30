BEGIN TRANSACTION;
LET $place = type::record("place", $id);
# Commit the launch retirement and all saved data changes together. Concurrent saves write the same place record.
LET $locked = UPDATE $place SET runtimeTicket = NONE, storeLaunch = NONE, serverPing = 0,
	storeKeys = 0, storeBytes = 0, profileCount = 0, profileBytes = 0,
	storeRevision = (storeRevision ?? 0) + 1, purgeToken = NONE, purgeUntil = NONE
	WHERE !deleted AND name = $name AND $purgeId IS NOT NONE AND purgeToken = $purgeId AND purgeUntil > time::now()
	RETURN VALUE id;
RETURN IF array::len($locked) = 1 {
	DELETE dataStoreEntry:[$id]..[$id + 1] RETURN NONE;
	DELETE playerProfile:[$id]..[$id + 1] RETURN NONE;
	DELETE profileLease:[$id]..[$id + 1] RETURN NONE;
	fn::endSessions(SELECT VALUE id FROM $place<-playing WHERE claimed IS NOT NONE, false);
	RETURN true;
} ELSE { false };
COMMIT TRANSACTION;
