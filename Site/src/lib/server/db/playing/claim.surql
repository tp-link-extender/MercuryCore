BEGIN TRANSACTION;
LET $target = (SELECT VALUE id FROM playing WHERE codeHash = crypto::sha256($code) LIMIT 1)[0];
# An unknown ticket has no place, which can't be updated
IF $target.valid {
	UPDATE $target.out SET lastSlotTaken = time::now() RETURN NONE;
};

# A full server leaves the ticket unclaimed
IF $target IS NONE { NONE } ELSE IF $target.valid AND fn::placeFull($target.out, $target.in) {
	"full"
} ELSE {
	# Either the browser or the native Client can identify a mobile session.
	LET $onMobile = ($mobile ?? false) OR ($target.mobile ?? false);
	# Claiming the ticket is a single statement, so it can only be used once, even by concurrent requests. The user may have been moderated since getting it
	LET $claimed = UPDATE $target SET valid = false, codeHash = NONE,
		connection = $connection, clientPort = $clientPort, engine = $year,
		profileLaunch = crypto::sha256(out.storeLaunch), claimed = time::now(), ping = time::now(), mobile = $onMobile
		WHERE valid AND out.clientVersion = $year AND out.storeLaunch != NONE AND out.storeLaunch != ""
			AND $year IN [2013, 2016] AND $connection != NONE AND $clientPort >= 1 AND $clientPort <= 65535
			AND fn::canJoinPlace(id, $onMobile) AND created > time::now() - 5m AND !(in<-moderation[WHERE active])
		RETURN VALUE id;

	IF array::len($claimed) > 0 {
		# A user plays in one place at a time. Without this, every earlier session could still be pinged for a day, so one user could count as many players
		fn::endSessions(
			SELECT VALUE id FROM $target.in->playing
			WHERE claimed IS NOT NONE AND id != $target,
			true
		);

		SELECT
			record::id(id) AS session,
			(
				SELECT
					record::id(id) AS id
				FROM $parent->place
			)[0] AS place,
			(
				SELECT
					record::id(id) AS id,
					permissionLevel,
					username
				FROM $parent<-user
			)[0] AS user
		FROM ONLY $target
	}
};
COMMIT TRANSACTION;
