BEGIN TRANSACTION;
# The session may have ended since its details were checked
IF record::exists($playing) {
	UPDATE $playing.out SET lastSlotTaken = time::now() RETURN NONE;

	# A client that took too long to load may have lost its slot to someone else since it claimed the ticket
	LET $full = fn::placeFull($playing.out, $playing.in);
	UPDATE $playing SET joined = time::now(), ping = time::now()
		WHERE !$full AND claimed IS NOT NONE AND joined IS NONE AND created > time::now() - 1h
		RETURN VALUE id
} ELSE {
	[]
};
COMMIT TRANSACTION;
