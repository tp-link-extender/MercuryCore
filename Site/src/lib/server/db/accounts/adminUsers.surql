SELECT status, username,
	id IN (SELECT VALUE out FROM moderation WHERE active = true) AS moderated
FROM user;
