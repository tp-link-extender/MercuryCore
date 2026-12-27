SELECT status, username,
	id IN (SELECT VALUE out FROM moderation WHERE active = true) AS moderated
FROM user WHERE fn::search(username, $query)
AND fn::userVisible(id, $includeModerated)
LIMIT 100;
