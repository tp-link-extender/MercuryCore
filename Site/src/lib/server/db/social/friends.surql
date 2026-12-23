SELECT status, username, !!(<-moderation[WHERE active = true]) AS moderated
FROM array::distinct(array::concat($id->friends->user, $id<-friends<-user))
WHERE ($search = "" OR string::contains(string::lowercase(username), $search))
AND ($includeModerated OR !(<-moderation[WHERE active = true]))
ORDER BY username ASC
LIMIT $pageSize START $offset;

count(SELECT VALUE id FROM array::distinct(array::concat($id->friends->user, $id<-friends<-user))
WHERE ($search = "" OR string::contains(string::lowercase(username), $search))
AND ($includeModerated OR !(<-moderation[WHERE active = true])));
