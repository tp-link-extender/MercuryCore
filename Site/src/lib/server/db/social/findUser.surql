SELECT record::id(id) AS id FROM user WHERE usernameLower = string::lowercase($username)
AND ($includeModerated OR id NOT IN (SELECT VALUE out FROM moderation WHERE active = true));
