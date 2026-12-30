BEGIN TRANSACTION;
# An unknown ticket has no place, which can't be updated
IF $playing.valid {
	UPDATE $playing.out SET lastSlotTaken = time::now() RETURN NONE;
};

# A full server leaves the ticket unclaimed
IF $playing.valid AND fn::placeFull($playing.out, $playing.in) {
	"full"
} ELSE {
	# Claiming the ticket is a single statement, so it can only be used once, even by concurrent requests. The user may have been moderated since getting it
	LET $claimed = UPDATE $playing SET valid = false, claimed = time::now(), ping = time::now()
		WHERE valid AND fn::canJoinPlace(id) AND created > time::now() - 5m AND !(in<-moderation[WHERE active])
		RETURN VALUE id;

	IF array::len($claimed) > 0 {
		# A user plays in one place at a time. Without this, every earlier session could still be pinged for a day, so one user could count as many players
		fn::endSessions(
			SELECT VALUE id FROM $playing.in->playing
			WHERE claimed IS NOT NONE AND id != $playing,
			true
		);

		SELECT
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
		FROM ONLY $playing
	}
};
COMMIT TRANSACTION;
