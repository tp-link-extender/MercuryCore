SELECT record::id(id) AS account, username, avatarRender AS version, avatarModel AS model,
	avatarTask.status AS status
FROM user WHERE usernameLower = string::lowercase($username) AND fn::userVisible(id, $includeModerated);
