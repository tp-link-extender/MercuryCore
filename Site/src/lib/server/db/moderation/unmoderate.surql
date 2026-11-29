# Only moderations that have already ended are cleared, so a new ban created while the user reacts can't be removed by a stale request
UPDATE moderation SET active = false WHERE out = $user AND active AND timeEnds <= time::now();
