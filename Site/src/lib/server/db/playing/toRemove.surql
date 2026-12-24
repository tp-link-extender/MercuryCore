# Which of a gameserver's players it has to remove: those who have been moderated in the same way that stops a ticket being claimed, and those who have claimed another ticket since.
# A session can also have finished before it was replaced, so finished sessions are checked against the user's current one
array::concat(
	(
		SELECT VALUE record::id(id) FROM $playing
		WHERE out = $place AND joined IS NOT NONE AND in<-moderation[WHERE active]
	),
	(
		SELECT VALUE record::id(id) FROM $ended
		WHERE place = $place AND joined IS NOT NONE AND (
			replaced
			OR user->playing[WHERE claimed IS NOT NONE]
			OR user<-moderation[WHERE active]
		)
	)
);
