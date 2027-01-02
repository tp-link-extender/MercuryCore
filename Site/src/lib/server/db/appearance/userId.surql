SELECT record::id(id) AS account, avatarRender AS version, avatarModel AS model,
	IF avatarTask.status IN ["Pending", "Rendering"] AND avatarTask.created + 1m > time::now() {
		record::id(avatarTask)
	} AS pending,
	avatarTask IS NOT NONE AND record::id(avatarTask) = avatarRender AS current
FROM user WHERE usernameLower = string::lowercase($username);
