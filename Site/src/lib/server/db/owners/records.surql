SELECT record::id(id) AS id, status, username FROM $usersList WHERE fn::userVisible(id, true);
SELECT record::id(id) AS id, name FROM $groupsList;
SELECT record::id(id) AS id, name FROM $assetsList;
