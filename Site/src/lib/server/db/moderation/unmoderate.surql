# Recheck eligibility in the write in case a moderator replaced the action during reactivation.
UPDATE moderation SET active = false
	WHERE out = $user AND active AND type IN ["Warning", "Ban"] AND timeEnds <= time::now();
