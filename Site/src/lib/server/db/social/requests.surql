SELECT status, username FROM array::distinct($user<-request<-user)
ORDER BY username ASC
LIMIT $pageSize START $offset;
