SELECT record::id(id) AS id, status, username, !fn::userVisible(id, true) AS banned FROM $user;
