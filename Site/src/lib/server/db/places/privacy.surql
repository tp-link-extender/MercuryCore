BEGIN TRANSACTION;
# A new link when the place becomes private, so links seen while it was public stop working
LET $wasPrivate = (SELECT VALUE privateServer FROM ONLY $place);
LET $wasLocked = $place.joinsDisabled ?? false;
LET $locked = $joinsDisabled ?? false;
UPDATE $place SET
	featured = IF $privateServer { false } ELSE { featured },
	privateServer = $privateServer,
	joinsDisabled = $locked,
	privateTicket = IF $privateServer AND (!$wasPrivate OR $locked != $wasLocked) {
		rand::id()
	} ELSE {
		privateTicket
	};
COMMIT TRANSACTION;
