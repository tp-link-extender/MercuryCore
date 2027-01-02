BEGIN TRANSACTION;
# Compete with ticket creation even when the account has no existing sessions to delete.
UPDATE $moderatee SET playRevision = (playRevision ?? 0) + 1 RETURN NONE;
# Only one moderation can be active, so a second action replaces the first even when two moderators act at once
UPDATE moderation SET active = false WHERE out = $moderatee AND active;
RELATE $user->moderation->$moderatee CONTENT {
	active: true,
	note: $reason,
	timeEnds: $timeEnds,
	type: $moderationAction,
};
LET $claimed = SELECT VALUE id FROM $moderatee->playing WHERE claimed IS NOT NONE;
fn::endSessions($claimed, true);
DELETE (SELECT VALUE id FROM $moderatee->playing WHERE valid) RETURN NONE;
fn::auditLog("Moderation", $note, $user);
# Return only the notices that were queued for this account so a busy retry queue cannot delay a ban.
LET $notices = $claimed.map(|$id| type::record("playRevocation", record::id($id)));
SELECT record::id(id) AS session, placeId, connection, launchHash FROM $notices;
COMMIT TRANSACTION;
