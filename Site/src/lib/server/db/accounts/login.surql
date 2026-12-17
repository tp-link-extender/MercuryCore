SELECT id, hashedPassword, locale FROM user
WHERE usernameLower = string::lowercase($username);
