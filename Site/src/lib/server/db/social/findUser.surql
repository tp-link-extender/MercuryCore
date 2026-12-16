SELECT record::id(id) AS id FROM user WHERE usernameLower = string::lowercase($username);
