SELECT VALUE username FROM user
WHERE ($term = "" OR string::contains(usernameLower, $term))
AND fn::userVisible(id, false)
ORDER BY username LIMIT 50;
