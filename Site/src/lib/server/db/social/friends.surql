SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
FROM array::distinct(array::concat($id->friends->user, $id<-friends<-user))
WHERE ($search = "" OR string::contains(string::lowercase(username), $search))
AND fn::userVisible(id, $includeModerated)
ORDER BY username ASC
LIMIT $pageSize START $offset;

count(SELECT VALUE id FROM array::distinct(array::concat($id->friends->user, $id<-friends<-user))
WHERE ($search = "" OR string::contains(string::lowercase(username), $search))
AND fn::userVisible(id, $includeModerated));
