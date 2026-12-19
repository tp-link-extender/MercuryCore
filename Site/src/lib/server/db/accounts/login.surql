SELECT id, username, hashedPassword, locale FROM user
WHERE usernameLower = string::lowercase($username);
