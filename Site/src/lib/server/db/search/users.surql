SELECT status, username,
	id IN (SELECT VALUE out FROM moderation WHERE active = true) AS moderated
FROM user WHERE fn::search(username, $query)
AND ($includeModerated OR id NOT IN (SELECT VALUE out FROM moderation WHERE active = true))
LIMIT 100;
