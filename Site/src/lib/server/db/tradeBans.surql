SELECT record::id(out) AS userId, active, time FROM moderation
WHERE out IN $users AND type IN ["Ban", "Termination"] AND (active OR time >= $since);
