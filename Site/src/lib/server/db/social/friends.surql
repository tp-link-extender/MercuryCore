SELECT status, username FROM array::distinct(array::concat($id->friends->user, $id<-friends<-user))
WHERE $search = "" OR string::contains(string::lowercase(username), $search)
ORDER BY username ASC
LIMIT $pageSize START $offset;

count(SELECT VALUE id FROM array::distinct(array::concat($id->friends->user, $id<-friends<-user))
WHERE $search = "" OR string::contains(string::lowercase(username), $search));
