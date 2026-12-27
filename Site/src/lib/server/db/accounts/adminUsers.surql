SELECT status, username,
	!fn::userVisible(id, true) AS banned,
	id IN (SELECT VALUE out FROM moderation WHERE active = true) AS moderated
FROM user;
