SELECT id, username, hashedPassword, locale, permissionLevel FROM user
WHERE usernameLower = string::lowercase($username);
