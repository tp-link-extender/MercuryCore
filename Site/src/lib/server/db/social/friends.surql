SELECT status, username FROM array::distinct(array::concat($id->friends->user, $id<-friends<-user)) LIMIT 500;
count(array::distinct(array::concat($id->friends->user, $id<-friends<-user)));
