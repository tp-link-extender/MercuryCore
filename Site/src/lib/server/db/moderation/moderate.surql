BEGIN TRANSACTION;
# Only one moderation can be active, so a second action replaces the first even when two moderators act at once
UPDATE moderation SET active = false WHERE out = $moderatee AND active;
RELATE $user->moderation->$moderatee CONTENT {
	active: true,
	note: $reason,
	timeEnds: $timeEnds,
	type: $moderationAction,
};
fn::auditLog("Moderation", $note, $user);
COMMIT TRANSACTION;
