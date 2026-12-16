SELECT record::id(id) AS id, permissionLevel
FROM user WHERE usernameLower = string::lowercase($username);
