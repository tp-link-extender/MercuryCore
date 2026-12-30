SELECT record::id(id) AS account, avatarRender AS version, avatarModel AS model,
	avatarTask IS NOT NONE AND record::id(avatarTask) = avatarRender AS current
FROM user WHERE usernameLower = string::lowercase($username);
