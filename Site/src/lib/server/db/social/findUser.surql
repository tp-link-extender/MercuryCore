SELECT record::id(id) AS id FROM user WHERE usernameLower = string::lowercase($username)
AND (fn::userVisible(id, $includeModerated) OR $accountsViewer.permissionLevel >= 4);
