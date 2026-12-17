SELECT status, username FROM array::distinct($id<-follows<-user)
ORDER BY username ASC
LIMIT $pageSize START $offset;
count(array::distinct($id<-follows<-user));
