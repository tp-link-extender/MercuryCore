SELECT id FROM user WHERE usernameLower = string::lowercase($username) AND fn::userVisible(id, true);
