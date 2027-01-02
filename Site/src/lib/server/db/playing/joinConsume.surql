BEGIN TRANSACTION;
IF record::exists($playing) {
	# Compete for the same place write as launch rotation and other slot claims.
	UPDATE $playing.out SET lastSlotTaken = time::now() RETURN NONE;
	LET $full = fn::placeFull($playing.out, $playing.in);
	LET $eligible = SELECT VALUE id FROM $playing
		WHERE in = $account AND in.username = $username AND out = $place
			AND !(in<-moderation[WHERE active]) AND fn::canJoinPlace(id, mobile ?? false)
			AND $year IN [2013, 2016] AND engine = $year AND out.clientVersion = $year
			AND $launch != NONE AND $launch != "" AND out.storeLaunch = $launch
			AND profileLaunch = crypto::sha256($launch)
			AND connection != NONE AND connection = $connection
			AND claimed > time::now() - 120s;
	IF array::len($eligible) = 0 { [] }
	ELSE IF $playing.admitted != NONE {
		IF $playing.active { [$playing] } ELSE { [] }
	} ELSE IF !$full {
		UPDATE $playing SET admitted = time::now(), ping = time::now()
			WHERE admitted IS NONE RETURN VALUE id
	} ELSE { [] }
} ELSE { [] };
COMMIT TRANSACTION;
